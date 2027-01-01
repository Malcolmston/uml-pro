export const MICROS = 1_000_000;
export const PLANS = [0, 20, 100, 200, 500, 1000] as const;
export type Plan = (typeof PLANS)[number];
export const isPlan = (value: unknown): value is Plan => PLANS.some((p) => p === value);
export const allowance = (plan: Plan) => (plan || 1) * MICROS;
export const freePeriod = (date = new Date(), paidEnd?: Date | null) => {
    // A return to Free gets a full month even when the subscription ends on the 31st.
    if (paidEnd && date >= paidEnd) {
        const until = new Date(paidEnd);
        until.setUTCMonth(until.getUTCMonth() + 2, 0);
        until.setUTCDate(Math.min(paidEnd.getUTCDate(), until.getUTCDate()));
        if (date < until) return { key: "free:" + paidEnd.toISOString(), end: until.toISOString() };
    }
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
    return { key: "free:" + start.toISOString(), end: end.toISOString() };
};
export const usd = (micros: number) =>
    (micros / MICROS).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
export type ModelOption = { id: string; name: string; input: number; output: number; cacheWrite: number; contextWindow?: number; maxOutput?: number; reasoning?: boolean };
export type BillingStatus = {
    plan: Plan;
    allowance: number;
    remaining: number;
    reserved: number;
    renews: string;
    checkout: boolean;
    paymentReviewRequired?: boolean;
    paymentAttention?: boolean;
    checkoutMode?: "test" | "live";
    portal?: boolean;
    scheduled?: Plan | null;
    changing?: Plan | null;
    carried?: number;
    models: ModelOption[];
};

export const CENT = MICROS / 100;
export type ChangeQuote = {
    from: Plan;
    target: Plan;
    renews: string;
    scheduled: Plan | null;
    credit: number;
    due: number;
    carry: number;
};
export function changeQuote(
    from: Plan,
    target: Plan,
    renews: string,
    scheduled: Plan | null,
    remaining: number,
): ChangeQuote {
    if (!from || !target || !Number.isSafeInteger(remaining) || remaining < 0) throw Error("Invalid paid balance");
    const total = allowance(target);
    // Keep fractional cents in the ledger. Stripe cannot charge a USD balance below 50 cents.
    let credit = target > from ? Math.min(total, Math.floor(remaining / CENT) * CENT) : 0;
    if (credit < total && total - credit < 50 * CENT) credit = total - 50 * CENT;
    return {
        from,
        target,
        renews,
        scheduled,
        credit,
        due: target > from ? total - credit : 0,
        carry: remaining - credit,
    };
}
