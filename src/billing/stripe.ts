import Stripe from "stripe";
import { allowance, freePeriod, type Plan, type ChangeQuote } from "./plans";
import { checkedPrice, changePlan } from "./changes";
import type { AccountRow } from "./store";
import type { PoolClient } from "pg";
import { accountRow, transaction } from "./store";
import { stripeConfig } from "./stripe-config";
import { canApplyGrant, paidEventInvoiceId, paidInvoiceGrant, stringId, riskEventCharge } from "./stripe-grants";

const config = stripeConfig(process.env);
const stripe = config ? new Stripe(config.key, { timeout: 10_000, maxNetworkRetries: 1 }) : null;
export const checkoutMode = config?.live ? "live" : "test";
export const checkoutEnabled = !!(stripe && config?.checkoutEnabled);
export const portalEnabled = !!(stripe && config?.portalConfiguration);
export function switchPlan(id: string, target: Plan, review: Partial<ChangeQuote>) {
    if (!stripe || !config) throw Error("Billing unavailable");
    return changePlan(stripe, config, id, target, review);
}
export async function checkout(id: string, plan: Plan) {
    if (!config?.checkoutEnabled || !stripe || !plan) throw new Error("Checkout is not configured");
    const { price: priceId } = await checkedPrice(stripe, config, plan);
    return transaction(async (db) => {
        const a = await accountRow(db, id);
        if (a.payment_review_required) throw new Error("Billing requires review");
        if (a.paid_end && new Date(a.paid_end) > new Date()) throw new Error("A paid cycle is already active");
        if (a.stripe_subscription) {
            const sub = await stripe!.subscriptions.retrieve(a.stripe_subscription);
            if (sub.livemode !== config.live || !["canceled", "incomplete_expired"].includes(sub.status))
                throw new Error("Manage your existing subscription first");
        }
        const customer =
            a.stripe_customer ??
            (
                await stripe!.customers.create(
                    { metadata: { uml_user: id, umlpro_environment: config.environment } },
                    { idempotencyKey: "uml-" + config.environment + "-customer-" + id },
                )
            ).id;
        await db.query("UPDATE uml_billing_account SET stripe_customer=$2 WHERE user_id=$1", [id, customer]);
        if (a.checkout_id) {
            const previous = await stripe!.checkout.sessions.retrieve(a.checkout_id);
            if (previous.livemode !== config.live || stringId(previous.customer) !== customer)
                throw new Error("Invalid checkout ownership");
            if (previous.status === "open") {
                if (
                    previous.metadata?.design === "2" &&
                    previous.metadata?.plan === String(plan) &&
                    previous.ui_mode === "embedded_page" &&
                    previous.automatic_tax.enabled === config.automaticTax &&
                    previous.client_secret
                )
                    return { clientSecret: previous.client_secret, publishableKey: config.publishableKey };
                await stripe!.checkout.sessions.expire(previous.id);
            }
            if (previous.status === "complete" && !a.stripe_subscription) {
                const subId = stringId(previous.subscription);
                if (!subId) throw new Error("Payment is processing");
                const pending = await stripe!.subscriptions.retrieve(subId);
                if (
                    pending.livemode !== config.live ||
                    stringId(pending.customer) !== customer ||
                    !["canceled", "incomplete_expired"].includes(pending.status)
                )
                    throw new Error("Payment is processing");
            }
        }
        const session = await stripe!.checkout.sessions.create(
            {
                branding_settings: {
                    display_name: "UML Pro",
                    background_color: "#ffffff",
                    button_color: "#6548df",
                    border_style: "rounded",
                    font_family: "inter",
                },
                mode: "subscription",
                ui_mode: "embedded_page",
                integration_identifier: "umlpro-embedded-qjvdwmsa",
                ...(config.automaticTax
                    ? {
                          automatic_tax: { enabled: true },
                          billing_address_collection: "required" as const,
                          customer_update: { address: "auto" as const },
                      }
                    : {}),
                allowed_payment_method_types: ["card", "link"],
                redirect_on_completion: "never",
                adaptive_pricing: { enabled: false },
                customer,
                client_reference_id: id,
                line_items: [{ price: priceId, quantity: 1 }],
                metadata: { design: "2", plan: String(plan), umlpro_environment: config.environment },
                subscription_data: { metadata: { uml_user: id, umlpro_environment: config.environment } },
            },
            {
                idempotencyKey:
                    "uml-" +
                    config.environment +
                    "-embedded-checkout-v2-" +
                    id +
                    "-" +
                    plan +
                    "-" +
                    (a.checkout_id ?? "initial"),
            },
        );
        if (session.livemode !== config.live || session.ui_mode !== "embedded_page" || !session.client_secret)
            throw new Error("Checkout unavailable");
        await db.query("UPDATE uml_billing_account SET checkout_id=$2 WHERE user_id=$1", [id, session.id]);
        return { clientSecret: session.client_secret, publishableKey: config.publishableKey };
    });
}
export async function portal(id: string) {
    if (!portalEnabled || !config?.portalConfiguration || !stripe) throw new Error("Portal unavailable");
    const portal = await stripe.billingPortal.configurations.retrieve(config.portalConfiguration);
    if (
        portal.livemode !== config.live ||
        !portal.active ||
        portal.features.subscription_update.enabled ||
        !portal.features.subscription_cancel.enabled ||
        portal.features.subscription_cancel.mode !== "at_period_end"
    )
        throw new Error("Unsafe portal configuration");
    return transaction(async (db) => {
        const a = await accountRow(db, id);
        if (!a.stripe_customer) throw new Error("No billing account");
        return (
            await stripe!.billingPortal.sessions.create({
                customer: a.stripe_customer,
                configuration: portal.id,
                return_url: config.origin + "/account#billing",
            })
        ).url;
    });
}
async function boundedBody(req: Request): Promise<string> {
    const max = 1_000_000;
    if (Number(req.headers.get("content-length")) > max || !req.body) throw new Error("Invalid length");
    const reader = req.body.getReader();
    let length = 0;
    const chunks: Uint8Array[] = [];
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            length += value.length;
            if (length > max) {
                await reader.cancel();
                throw new Error("Invalid length");
            }
            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }
    const body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.length;
    }
    return new TextDecoder().decode(body);
}
async function poolPaymentAttention(customer: string, userId: string, sub: string) {
    await transaction(async (db) => {
        // Do not overwrite an existing unrelated or newer subscription.
        await db.query(
            "UPDATE uml_billing_account SET payment_attention=true WHERE stripe_customer=$1 AND user_id=$2 AND (stripe_subscription=$3 OR stripe_subscription IS NULL)",
            [customer, userId, sub],
        );
    });
}
export async function webhook(req: Request) {
    if (!stripe || !config) return new Response("Unavailable", { status: 503 });
    const signature = req.headers.get("stripe-signature");
    if (!signature) return new Response("Missing signature", { status: 400 });
    let event: Stripe.Event;
    try {
        event = await stripe.webhooks.constructEventAsync(await boundedBody(req), signature, config.webhookSecret);
    } catch {
        return new Response("Invalid signature or body", { status: 400 });
    }
    if (event.livemode !== config.live || event.account)
        return new Response("Wrong Stripe environment", { status: 400 });
    const risk = riskEventCharge(event, config.live);
    try {
        if (risk) {
            const charge = await stripe.charges.retrieve(risk.chargeId);
            const customer = stringId(charge.customer);
            if (charge.livemode !== config.live || !customer) return new Response("Ignored");
            if (risk.kind === "charge.refunded" && charge.amount_refunded <= 0) return new Response("Ignored");
            await transaction(async (db) => {
                const a = (
                    await db.query("SELECT user_id FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE", [
                        customer,
                    ])
                ).rows[0];
                if (!a) return;
                await db.query(
                    "INSERT INTO uml_billing_risk_event(event_id,user_id,event_type,charge_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
                    [event.id, a.user_id, risk.kind, charge.id],
                );
                await db.query("UPDATE uml_billing_account SET payment_review_required=true WHERE user_id=$1", [
                    a.user_id,
                ]);
            });
            return new Response("OK");
        }
        if (event.type === "customer.subscription.deleted") {
            const sub = await stripe.subscriptions.retrieve(event.data.object.id);
            await transaction((db) => applyReturnToFree(db, sub, config));
            return new Response("OK");
        }
        if (event.type === "invoice.payment_failed") {
            const invoice = await stripe.invoices.retrieve(event.data.object.id);
            const customer = stringId(invoice.customer),
                sub = stringId(invoice.parent?.subscription_details?.subscription);
            if (
                invoice.billing_reason !== "subscription_update" &&
                customer &&
                sub &&
                invoice.livemode === config.live &&
                invoice.status === "open"
            ) {
                const subscription = await stripe.subscriptions.retrieve(sub);
                if (
                    subscription.livemode === config.live &&
                    stringId(subscription.customer) === customer &&
                    subscription.metadata.umlpro_environment === config.environment &&
                    subscription.metadata.uml_user
                ) {
                    await poolPaymentAttention(customer, subscription.metadata.uml_user, sub);
                }
            }
            return new Response("OK");
        }
    } catch {
        console.error("Stripe billing event verification failed");
        return new Response("Retry later", { status: 503 });
    }
    const invoiceId = paidEventInvoiceId(event, config.live);
    if (!invoiceId) return new Response("Ignored");
    try {
        // Retrieve current canonical records with SDK's pinned API version. A CLI listener may
        // forward a different event API version, or the invoice may have changed after emission.
        const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ["discounts"] });
        const subscriptionId = stringId(invoice.parent?.subscription_details?.subscription);
        if (!subscriptionId) return new Response("Ignored");
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        await transaction((db) => applyPaidInvoice(db, invoice, subscription, config, event.id));
    } catch {
        console.error("Stripe invoice verification or grant failed");
        return new Response("Retry later", { status: 503 });
    }
    return new Response("OK");
}

// Call only with canonical Stripe records from a signature-verified, direct account webhook.
export async function applyPaidInvoice(
    db: PoolClient,
    invoice: Stripe.Invoice,
    sub: Stripe.Subscription,
    cfg: NonNullable<typeof config>,
    eventId: string,
) {
    const a = (
        await db.query<AccountRow>("SELECT * FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE", [
            stringId(invoice.customer),
        ])
    ).rows[0];
    if (!a || a.payment_review_required) return;
    const change = a.plan_change;
    const grant = paidInvoiceGrant(invoice, sub, cfg, change);
    if (!grant) {
        if (
            change &&
            invoice.billing_reason === "subscription_update" &&
            invoice.parent?.subscription_details?.metadata?.uml_change === change.id
        )
            throw Error("Pending upgrade invoice failed verification");
        return;
    }
    if (a.user_id !== grant.userId) return;
    const upgrade = invoice.billing_reason === "subscription_update";
    const renewal = invoice.billing_reason === "subscription_cycle";
    if (upgrade) {
        if (
            !change ||
            a.plan !== change.from ||
            a.stripe_subscription !== grant.subscription ||
            a.paid_end?.toISOString() !== change.renews ||
            !a.paid_start ||
            grant.start <= a.paid_start ||
            grant.start >= a.paid_end ||
            grant.start > new Date() ||
            grant.end <= new Date()
        )
            return;
    } else if (!canApplyGrant(a, grant)) return;
    if (renewal && a.stripe_subscription !== grant.subscription) return;
    const downgrade = renewal && grant.plan < a.plan && a.paid_end?.getTime() === grant.start.getTime();
    if (downgrade && a.scheduled_plan !== grant.plan && change?.target !== grant.plan) return;
    const inserted = await db.query(
        "INSERT INTO uml_billing_paid_invoice(invoice_id,event_id,user_id,subscription,plan,period_start,period_end) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING invoice_id",
        [grant.invoiceId, eventId, grant.userId, grant.subscription, grant.plan, grant.start, grant.end],
    );
    if (!inserted.rowCount) return;
    const key = "paid:" + grant.start.toISOString();
    let carry = 0;
    if ((downgrade || upgrade) && a.paid_start) {
        const previous = await db.query(
            "UPDATE uml_ai_period SET rollover_to=$3 WHERE user_id=$1 AND period_key=$2 RETURNING allowance-spent-reserved AS balance",
            [a.user_id, "paid:" + a.paid_start.toISOString(), key],
        );
        // A legacy subscriber may never have opened the AI panel during their paid month.
        carry = Math.max(0, Number(previous.rows[0]?.balance ?? allowance(a.plan)) - (upgrade ? change!.credit : 0));
    }
    await db.query("INSERT INTO uml_ai_period(user_id,period_key,allowance) VALUES($1,$2,$3)", [
        grant.userId,
        key,
        allowance(grant.plan) + carry,
    ]);
    await db.query(
        "UPDATE uml_billing_account SET stripe_subscription=$2,plan=$3,paid_start=$4,paid_end=$5,payment_attention=false,scheduled_plan=NULL,plan_change=NULL WHERE user_id=$1",
        [grant.userId, grant.subscription, grant.plan, grant.start, grant.end],
    );
}

// Only return unused credits when a voluntary cancellation reaches the paid boundary.
// Changing plan to 0 and marking the source ledger in the same transaction prevents replays.
export async function applyReturnToFree(db: PoolClient, sub: Stripe.Subscription, cfg: NonNullable<typeof config>) {
    if (
        sub.livemode !== cfg.live ||
        sub.metadata.umlpro_environment !== cfg.environment ||
        sub.status !== "canceled" ||
        sub.cancellation_details?.reason !== "cancellation_requested" ||
        !sub.ended_at
    )
        return;
    const a = (
        await db.query<AccountRow>("SELECT * FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE", [
            stringId(sub.customer),
        ])
    ).rows[0];
    if (
        !a?.plan ||
        a.payment_review_required ||
        a.user_id !== sub.metadata.uml_user ||
        a.stripe_subscription !== sub.id ||
        !a.paid_start ||
        !a.paid_end ||
        sub.ended_at * 1000 !== a.paid_end.getTime()
    )
        return;
    const { key } = freePeriod(a.paid_end, a.paid_end);
    const previous = await db.query(
        "UPDATE uml_ai_period SET rollover_to=$3 WHERE user_id=$1 AND period_key=$2 RETURNING allowance-spent-reserved AS balance",
        [a.user_id, "paid:" + a.paid_start.toISOString(), key],
    );
    const carry = Math.max(0, Number(previous.rows[0]?.balance ?? allowance(a.plan)));
    await db.query(
        "INSERT INTO uml_ai_period(user_id,period_key,allowance) VALUES($1,$2,$3) ON CONFLICT (user_id,period_key) DO UPDATE SET allowance=uml_ai_period.allowance+$4",
        [a.user_id, key, allowance(0) + carry, carry],
    );
    await db.query(
        "UPDATE uml_billing_account SET plan=0,scheduled_plan=NULL,plan_change=NULL,payment_attention=false WHERE user_id=$1",
        [a.user_id],
    );
}
