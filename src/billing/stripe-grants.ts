import type Stripe from "stripe";
import type { PendingChange } from "./store";
import { CENT, PLANS, type Plan } from "./plans";
import type { StripeTestConfig } from "./stripe-config";

export const stringId = (id: string | { id: string } | null | undefined) => (typeof id === "string" ? id : id?.id);
export type PaidGrant = {
    invoiceId: string;
    customer: string;
    subscription: string;
    userId: string;
    plan: Plan;
    start: Date;
    end: Date;
};
export type GrantAccount = {
    user_id: string;
    stripe_customer: string | null;
    stripe_subscription: string | null;
    paid_start: Date | null;
    paid_end: Date | null;
    payment_review_required?: boolean;
};
/** Only one full, actually paid recurring plan cycle can grant allowance. */
export function paidInvoiceGrant(
    invoice: Stripe.Invoice,
    subscription: Stripe.Subscription,
    config: StripeTestConfig,
    change?: PendingChange | null,
): PaidGrant | null {
    const upgrade = invoice.billing_reason === "subscription_update";
    if (
        upgrade &&
        (!change ||
            change.target <= change.from ||
            change.subscription !== subscription.id ||
            invoice.parent?.subscription_details?.metadata?.uml_change !== change.id ||
            change.credit < 0 ||
            change.credit % CENT !== 0 ||
            change.credit > change.target * 100 * CENT)
    )
        return null;
    const discount = upgrade ? change!.credit / CENT : 0;
    if (discount) {
        const d = invoice.discounts?.[0],
            amount = invoice.total_discount_amounts?.[0];
        if (
            !d ||
            typeof d === "string" ||
            invoice.discounts.length !== 1 ||
            !change?.coupon ||
            stringId(d.source.coupon) !== change.coupon ||
            invoice.total_discount_amounts?.length !== 1 ||
            amount?.amount !== discount ||
            stringId(amount.discount) !== d.id ||
            invoice.total_pretax_credit_amounts?.some(
                (t) => t.type !== "discount" || stringId(t.discount) !== d.id || t.amount !== discount,
            )
        )
            return null;
    } else if (
        invoice.discounts?.length ||
        invoice.total_discount_amounts?.some((t) => t.amount !== 0) ||
        invoice.total_pretax_credit_amounts?.some((t) => t.amount !== 0)
    )
        return null;
    const customer = stringId(invoice.customer),
        subscriptionId = stringId(invoice.parent?.subscription_details?.subscription);
    if (
        invoice.livemode !== config.live ||
        subscription.livemode !== config.live ||
        invoice.status !== "paid" ||
        !["subscription_create", "subscription_cycle", "subscription_update"].includes(invoice.billing_reason ?? "") ||
        invoice.collection_method !== "charge_automatically" ||
        invoice.currency !== "usd" ||
        invoice.amount_remaining !== 0 ||
        (invoice.amount_paid_off_stripe ?? 0) !== 0 ||
        invoice.post_payment_credit_notes_amount !== 0 ||
        !customer ||
        !subscriptionId ||
        subscriptionId !== subscription.id ||
        stringId(subscription.customer) !== customer ||
        subscription.metadata.umlpro_environment !== config.environment ||
        !subscription.metadata.uml_user ||
        !["active", "past_due"].includes(subscription.status)
    )
        return null;
    const line = invoice.lines.data.length === 1 && !invoice.lines.has_more ? invoice.lines.data[0] : undefined;
    const price = stringId(line?.pricing?.price_details?.price);
    const plan = PLANS.find((p) => p !== 0 && config.prices[p] === price);
    if (
        !line ||
        line.livemode !== config.live ||
        !plan ||
        line.quantity !== 1 ||
        line.amount !== plan * 100 ||
        (upgrade && change!.target !== plan) ||
        invoice.amount_paid !== plan * 100 - discount ||
        invoice.amount_due !== plan * 100 - discount ||
        line.parent?.type !== "subscription_item_details" ||
        line.parent.subscription_item_details?.proration !== false ||
        line.parent.subscription_item_details.subscription !== subscriptionId ||
        subscription.items.has_more ||
        subscription.items.data.length !== 1 ||
        subscription.items.data[0]?.price.id !== price ||
        subscription.items.data[0]?.quantity !== 1
    )
        return null;
    if (config.automaticTax) {
        const taxes = invoice.total_taxes ?? [];
        // The user chose tax-inclusive USD prices. Allow only a complete automatic calculation,
        // only the recorded one-use discount, and the exact tax-inclusive payment.
        if (
            !invoice.automatic_tax?.enabled ||
            invoice.automatic_tax.status !== "complete" ||
            invoice.automatic_tax.disabled_reason ||
            !subscription.automatic_tax?.enabled ||
            subscription.automatic_tax.disabled_reason ||
            subscription.items.data[0]?.price.tax_behavior !== "inclusive" ||
            invoice.total !== plan * 100 - discount ||
            invoice.subtotal !== plan * 100 ||
            invoice.starting_balance !== 0 ||
            invoice.amount_overpaid !== 0 ||
            line.discounts.length ||
            taxes.some((t) => t.tax_behavior !== "inclusive" || !Number.isSafeInteger(t.amount) || t.amount < 0) ||
            invoice.total_excluding_tax !== plan * 100 - discount - taxes.reduce((sum, t) => sum + t.amount, 0) ||
            (invoice.total_excluding_tax ?? -1) < 0
        )
            return null;
    }
    const { start, end } = line.period;
    if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        end - start < 27 * 86400 ||
        end - start > 32 * 86400
    )
        return null;
    return {
        invoiceId: invoice.id,
        customer,
        subscription: subscriptionId,
        userId: subscription.metadata.uml_user,
        plan,
        start: new Date(start * 1000),
        end: new Date(end * 1000),
    };
}
/** Reject out-of-order, overlapping, cross-account and duplicate cycle grants. */
export function canApplyGrant(account: GrantAccount, grant: PaidGrant, now = new Date()): boolean {
    return (
        !account.payment_review_required &&
        account.user_id === grant.userId &&
        account.stripe_customer === grant.customer &&
        grant.start <= now &&
        grant.end > now &&
        (!account.paid_start || new Date(account.paid_start) < grant.start) &&
        (!account.paid_end || new Date(account.paid_end) <= grant.start)
    );
}
export function paidEventInvoiceId(event: Stripe.Event, live = false): string | null {
    return event.livemode === live &&
        !event.account &&
        event.type === "invoice.paid" &&
        event.data.object.id.startsWith("in_")
        ? event.data.object.id
        : null;
}

/** Only a signed direct-account event in the configured mode may cause a billing hold. */
export function riskEventCharge(event: Stripe.Event, live: boolean): { chargeId: string; kind: string } | null {
    if (event.account || event.livemode !== live) return null;
    const chargeId =
        event.type === "charge.refunded"
            ? event.data.object.id
            : event.type === "charge.dispute.created" || event.type === "radar.early_fraud_warning.created"
              ? stringId(event.data.object.charge)
              : null;
    return chargeId && /^ch_[A-Za-z0-9_]+$/.test(chargeId) ? { chargeId, kind: event.type } : null;
}
