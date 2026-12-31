import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import type { StripeConfig } from "./stripe-config";
import { CENT, changeQuote, type Plan, type ChangeQuote } from "./plans";
import { accountRow, period, transaction, type PendingChange } from "./store";
import { stringId } from "./stripe-grants";

export class ChangeError extends Error {}
const busy = "A plan change is already processing. Refresh to see your balance.";
const stale = "Your balance or subscription changed. Refresh and review the new total.";
function sameQuote(q: ChangeQuote, v: Partial<ChangeQuote>) {
    return (Object.keys(q) as (keyof ChangeQuote)[]).every((k) => q[k] === v[k]);
}
export async function checkedPrice(stripe: Stripe, config: StripeConfig, plan: Plan) {
    const id = config.prices[plan];
    if (!id) throw Error("Invalid plan");
    const p = await stripe.prices.retrieve(id, { expand: ["product"] });
    const product = p.product;
    if (
        !p.active ||
        p.livemode !== config.live ||
        p.currency !== "usd" ||
        p.unit_amount !== plan * 100 ||
        p.recurring?.interval !== "month" ||
        p.recurring.interval_count !== 1 ||
        p.recurring.usage_type !== "licensed" ||
        typeof product === "string" ||
        product.deleted ||
        !product.active
    )
        throw Error("Invalid monthly price");
    if (config.automaticTax && (p.tax_behavior !== "inclusive" || product.tax_code !== config.taxCode))
        throw Error("Invalid tax treatment");
    if (config.accountId && (await stripe.accounts.retrieveCurrent()).id !== config.accountId)
        throw Error("Stripe account mismatch");
    return { price: id, product: product.id };
}

export async function changePlan(
    stripe: Stripe,
    config: StripeConfig,
    user: string,
    target: Plan,
    review: Partial<ChangeQuote>,
) {
    if (!config.checkoutEnabled || !target || !review) throw new ChangeError("Plan changes are unavailable.");
    const price = await checkedPrice(stripe, config, target);
    // Commit the intent before an external write. A retry must reuse both Stripe idempotency keys.
    const change = await transaction(async (db) => {
        const a = await accountRow(db, user);
        const p = await period(db, user, a);
        if (a.payment_review_required || !a.stripe_subscription || !p.plan || a.payment_attention)
            throw new ChangeError("Check your subscription and payment method before switching plans.");
        const remaining = Math.max(0, p.allowance - p.spent - p.reserved);
        const quote = changeQuote(p.plan, target, p.renews, p.scheduled, remaining);
        if (!sameQuote(quote, review)) throw new ChangeError(stale);
        if (a.plan_change) {
            if (a.plan_change.target !== target || Date.now() - a.plan_change.created > 23 * 3600_000)
                throw new ChangeError(busy);
            return a.plan_change;
        }
        if (p.reserved) throw new ChangeError("Wait for your AI requests to settle, then review the total again.");
        if ((p.plan === target && !p.scheduled) || target === p.scheduled) throw new ChangeError(stale);
        if (a.paid_end!.getTime() - Date.now() < 5 * 60_000 || Date.now() - a.paid_start!.getTime() < 1000)
            throw new ChangeError("Your plan is renewing. Try again shortly.");
        const intent: PendingChange = {
            ...quote,
            id: randomUUID(),
            created: Date.now(),
            subscription: a.stripe_subscription,
        };
        await db.query("UPDATE uml_billing_account SET plan_change=$2 WHERE user_id=$1", [user, intent]);
        return intent;
    });
    const upgrade = target > change.from;
    let dispatch = false;
    try {
        const sub = await stripe.subscriptions.retrieve(change.subscription);
        const item = sub.items.data[0];
        const a = await transaction((db) => accountRow(db, user));
        if (a.plan_change?.id !== change.id) return;
        if (
            sub.livemode !== config.live ||
            stringId(sub.customer) !== a.stripe_customer ||
            sub.metadata.uml_user !== user ||
            sub.metadata.umlpro_environment !== config.environment ||
            sub.status !== "active" ||
            sub.pending_update ||
            sub.schedule ||
            sub.pause_collection ||
            sub.cancel_at_period_end ||
            sub.cancel_at ||
            sub.collection_method !== "charge_automatically" ||
            !item ||
            item.quantity !== 1 ||
            sub.items.data.length !== 1 ||
            sub.items.has_more ||
            (config.automaticTax && !sub.automatic_tax?.enabled)
        )
            throw new ChangeError("Check your current subscription in Manage billing before changing plans.");
        if (sub.metadata.uml_change === change.id) {
            if (upgrade) return; // The paid invoice webhook owns the switch.
        } else {
            if (
                item.price.id !== config.prices[change.scheduled ?? change.from] ||
                item.current_period_end * 1000 !== Date.parse(change.renews) ||
                sub.discounts.length ||
                item.discounts.length
            )
                throw new ChangeError(stale);
            let coupon = change.coupon;
            if (change.credit && !coupon) {
                const c = await stripe.coupons.create(
                    {
                        name: "Unused UML Pro credits",
                        duration: "once",
                        max_redemptions: 1,
                        currency: "usd",
                        amount_off: change.credit / CENT,
                        applies_to: { products: [price.product] },
                        metadata: { uml_change: change.id },
                    },
                    { idempotencyKey: "uml-credit-" + change.id },
                );
                coupon = c.id;
                const saved = await transaction((db) =>
                    db.query(
                        "UPDATE uml_billing_account SET plan_change=plan_change || jsonb_build_object('coupon',$3::text) WHERE user_id=$1 AND plan_change->>'id'=$2",
                        [user, change.id, coupon],
                    ),
                );
                if (!saved.rowCount) return;
            }
            dispatch = true;
            await stripe.subscriptions.update(
                sub.id,
                {
                    items: [{ id: item.id, price: price.price, quantity: 1 }],
                    metadata: { uml_change: change.id },
                    proration_behavior: "none",
                    payment_behavior: "error_if_incomplete",
                    ...(upgrade
                        ? {
                              billing_cycle_anchor: { type: "now" as const },
                              ...(coupon ? { discounts: [{ coupon }] } : {}),
                          }
                        : {}),
                },
                { idempotencyKey: "uml-switch-" + change.id },
            );
        }
        if (!upgrade)
            await transaction((db) =>
                db.query(
                    "UPDATE uml_billing_account SET scheduled_plan=$3,plan_change=NULL WHERE user_id=$1 AND plan_change->>'id'=$2",
                    [user, change.id, target === change.from ? null : target],
                ),
            );
    } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // Never unlock a possibly successful payment on a timeout or concurrent retry.
        if (e instanceof ChangeError || status === 400 || status === 402 || status === 403 || status === 404) {
            await transaction((db) =>
                db.query("UPDATE uml_billing_account SET plan_change=NULL WHERE user_id=$1 AND plan_change->>'id'=$2", [
                    user,
                    change.id,
                ]),
            );
            if (e instanceof ChangeError) throw e;
            if (status === 402)
                throw new ChangeError("Payment failed. Update your card in Manage billing and try again.");
            throw new ChangeError("Stripe could not change your plan. Your current plan is unchanged.");
        }
        if (!dispatch && !(e as { type?: string }).type) throw e;
        throw new ChangeError("We could not confirm the change. Retry the same plan to check its status.");
    }
}
