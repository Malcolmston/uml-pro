import type { PoolClient } from "pg";
import { pool } from "../accounts/server";
import { isPlan, type Plan } from "../billing/plans";
import { privateLimit, storageLimits, type WorkspaceUsage } from "./limits";

// Count the live document once. Internal backup revisions don't eat into the user's quota.
// Rows from before this migration are measured on read until their next save.
export const byteExpression = "octet_length(snapshot::text)::bigint + octet_length(name) + octet_length(description)";
export const storedBytes = "COALESCE(storage_bytes," + byteExpression + ")";
export async function workspaceUsage(owner: string, db: Pick<PoolClient, "query"> = pool): Promise<WorkspaceUsage> {
    const row = (
        await db.query(
            `SELECT
   COALESCE((SELECT plan FROM uml_billing_account WHERE user_id=$1 AND paid_start<=now() AND paid_end>now()),0) AS plan,
   (SELECT limit_bytes FROM uml_storage_override WHERE user_id=$1) AS custom,
   COALESCE(sum(${storedBytes}),0) + (
       SELECT coalesce(sum(t.storage_bytes),0) FROM uml_chat_turn t JOIN uml_project p ON p.id=t.project_id
       WHERE t.user_id=$1 AND p.deleted_at IS NULL AND (p.owner_id=$1 OR EXISTS(
           SELECT 1 FROM uml_project_member m WHERE m.project_id=p.id AND m.user_id=$1 AND m.role='editor'))
   ) AS bytes,
   count(*) FILTER (WHERE NOT listed) AS private_count,
   count(*) FILTER (WHERE listed) AS public_count
   FROM uml_project WHERE owner_id=$1 AND deleted_at IS NULL`,
            [owner],
        )
    ).rows[0];
    const plan: Plan = isPlan(row.plan) ? row.plan : 0;
    return {
        plan,
        bytes: Number(row.bytes),
        limit: row.custom === null ? storageLimits[plan] : Number(row.custom),
        privateCount: Number(row.private_count),
        publicCount: Number(row.public_count),
        privateLimit: privateLimit(plan),
    };
}
// Serialize all concurrent changes to the same owner's capacity, including collaborator saves.
export async function lockOwner(db: PoolClient, owner: string) {
    await db.query('SELECT id FROM "user" WHERE id=$1 FOR NO KEY UPDATE', [owner]);
}
export async function documentBytes(db: PoolClient, name: string, description: string, snapshot: string) {
    const r = await db.query(
        `SELECT ${byteExpression} AS bytes FROM (SELECT $1::text AS name,$2::text AS description,$3::jsonb AS snapshot) s`,
        [name, description, snapshot],
    );
    return Number(r.rows[0].bytes);
}
