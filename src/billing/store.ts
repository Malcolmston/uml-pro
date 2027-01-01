import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../accounts/server";
import { allowance, freePeriod, type Plan, type ChangeQuote } from "./plans";
import { preferredModel } from "./selection";
import { estimateHold, modelsFor, outputLimit } from "./models";
export async function transaction<T>(fn: (db: PoolClient) => Promise<T>) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        const result = await fn(db);
        await db.query("COMMIT");
        return result;
    } catch (e) {
        await db.query("ROLLBACK");
        throw e;
    } finally {
        db.release();
    }
}
export type PendingChange = ChangeQuote & { id: string; subscription: string; created: number; coupon?: string };
export type AccountRow = {
    scheduled_plan: Plan | null;
    plan_change: PendingChange | null;
    user_id: string;
    stripe_customer: string | null;
    stripe_subscription: string | null;
    checkout_id: string | null;
    plan: Plan;
    paid_start: Date | null;
    paid_end: Date | null;
    payment_review_required: boolean;
    payment_attention: boolean;
};
export async function accountRow(db: PoolClient, id: string): Promise<AccountRow> {
    await db.query("INSERT INTO uml_billing_account(user_id) VALUES($1) ON CONFLICT DO NOTHING", [id]);
    return (await db.query<AccountRow>("SELECT * FROM uml_billing_account WHERE user_id=$1 FOR UPDATE", [id])).rows[0]!;
}
export async function period(db: PoolClient, id: string, locked?: AccountRow) {
    const account = locked ?? (await accountRow(db, id));
    const paid =
        account.plan !== 0 &&
        account.paid_start &&
        account.paid_end &&
        account.paid_start <= new Date() &&
        account.paid_end > new Date();
    const plan = paid ? account.plan : 0;
    const { key, end } = paid
        ? { key: "paid:" + account.paid_start!.toISOString(), end: account.paid_end!.toISOString() }
        : freePeriod(new Date(), account.paid_end);
    await db.query("INSERT INTO uml_ai_period(user_id,period_key,allowance) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [
        id,
        key,
        allowance(plan),
    ]);
    const row = (
        await db.query(
            "SELECT allowance,spent,reserved FROM uml_ai_period WHERE user_id=$1 AND period_key=$2 FOR UPDATE",
            [id, key],
        )
    ).rows[0]!;
    return {
        plan,
        key,
        scheduled: paid ? account.scheduled_plan : null,
        changing: account.plan_change?.target,
        carried: Math.max(0, Number(row.allowance) - allowance(plan)),
        renews: end,
        allowance: Number(row.allowance),
        spent: Number(row.spent),
        reserved: Number(row.reserved),
        paymentReviewRequired: account.payment_review_required,
        paymentAttention: account.payment_attention,
    };
}
export const statusFor = (id: string) => transaction((db) => period(db, id));
export async function reserve(id: string, modelId: string | undefined, requestBytes: number) {
    const current = await statusFor(id);
    if (current.paymentReviewRequired)
        return { error: "AI billing requires review. Contact support.", status: 402 } as const;
    const models = await modelsFor(current.plan);
    const model = modelId
        ? models.find((m) => m.id === modelId)
        : preferredModel(models, current.plan);
    if (!model) return { error: "This model is not available on your plan.", status: 403 } as const;

    return transaction(async (db) => {
        const p = await period(db, id);
        if (p.paymentReviewRequired)
            return { error: "AI billing requires review. Contact support.", status: 402 } as const;
        if (p.changing) return { error: "Plan change in progress. Retry shortly.", status: 409 } as const;
        if (p.plan !== current.plan) return { error: "Your plan changed. Retry.", status: 409 } as const;
        const remaining = p.allowance - p.spent - p.reserved;
        const inputHold = estimateHold(model, requestBytes, 0);
        const maxOutputTokens = Math.min(outputLimit(model), Math.floor((remaining - inputHold) / (model.output * 1_000_000)));
        const hold = estimateHold(model, requestBytes, maxOutputTokens);
        if (maxOutputTokens < 1024 || remaining < hold)
            return { error: "Insufficient AI credits for this request.", status: 402 } as const;
        const usageId = randomUUID();
        await db.query("UPDATE uml_ai_period SET reserved=reserved+$3 WHERE user_id=$1 AND period_key=$2", [
            id,
            p.key,
            hold,
        ]);
        await db.query("INSERT INTO uml_ai_usage(id,user_id,period_key,model,hold) VALUES($1,$2,$3,$4,$5)", [
            usageId,
            id,
            p.key,
            model.id,
            hold,
        ]);
        return { usageId, model, hold, maxOutputTokens } as const;
    });
}
export async function settle(usageId: string, cost: number) {
    if (!Number.isSafeInteger(cost) || cost < 0) throw new Error("Invalid provider cost");
    await transaction(async (db) => {
        const row = (
            await db.query(
                "UPDATE uml_ai_usage SET cost=$2,settled_at=now() WHERE id=$1 AND settled_at IS NULL RETURNING user_id,period_key,hold",
                [usageId, cost],
            )
        ).rows[0];
        if (!row) return;
        const settled = await db.query(
            "UPDATE uml_ai_period SET reserved=reserved-$3,spent=spent+$4 WHERE user_id=$1 AND period_key=$2 RETURNING rollover_to",
            [row.user_id, row.period_key, row.hold, cost],
        );
        // An in-flight request at downgrade renewal reserved its maximum cost.
        // Release the unused portion once, into the period that received the balance.
        let to = settled.rows[0].rollover_to;
        while (to) {
            const dest = await db.query(
                "UPDATE uml_ai_period SET allowance=allowance+$3 WHERE user_id=$1 AND period_key=$2 RETURNING rollover_to",
                [row.user_id, to, Number(row.hold) - cost],
            );
            to = dest.rows[0].rollover_to;
        }
    });
}
