import { transaction } from "../billing/store";
import { lockOwner, workspaceUsage } from "../projects/quota";
import { LimitError } from "../projects/limits";
import { pool } from "../accounts/server";
import type { ChatIdentity, SavedTurn } from "./history";

// A chat belongs to one account, even on a project with multiple editors.
const editable = `EXISTS(SELECT 1 FROM uml_project p WHERE p.id=$2 AND p.deleted_at IS NULL
    AND (p.owner_id=$1 OR EXISTS(SELECT 1 FROM uml_project_member m
        WHERE m.project_id=p.id AND m.user_id=$1 AND m.role='editor')))`;

// Charge only the author’s own transcript. Roll back a write beyond their limit.
async function save(user: string, sql: string, args: unknown[]) {
    return transaction(async (db) => {
        await lockOwner(db, user);
        const result = await db.query(sql, args);
        if (!result.rowCount) return false;
        const usage = await workspaceUsage(user, db);
        if (usage.limit !== null && usage.bytes > usage.limit)
            throw new LimitError("Cloud storage is full. Delete an old chat or project to make room.");
        return true;
    });
}

export async function startTurn(user: string, key: ChatIdentity, prompt: string, resume: boolean) {
    const args = [user, key.project, key.thread, key.turn, key.scope, key.base, prompt];
    if (resume) {
        const result = await pool.query(
            `SELECT 1 FROM uml_chat_turn WHERE user_id=$1 AND project_id=$2 AND thread_id=$3 AND id=$4
         AND scope=$5 AND base=$6 AND prompt=$7 AND NOT complete AND ${editable}`,
            args,
        );
        return !!result.rowCount;
    }
    return save(
        user,
        `INSERT INTO uml_chat_turn(user_id,project_id,thread_id,id,scope,base,prompt)
        SELECT $1,$2,$3,$4,$5,$6,$7 WHERE ${editable} ON CONFLICT DO NOTHING`,
        args,
    );
}
export async function recordReply(
    user: string,
    key: ChatIdentity,
    reply: Pick<SavedTurn, "answer" | "changes" | "question" | "complete">,
) {
    // Update only. A reply arriving after a deletion must never recreate that chat.
    return save(
        user,
        `UPDATE uml_chat_turn SET answer=answer || $5, changes=changes || $6::jsonb,
        question=$7,complete=$8,updated_at=now()
        WHERE user_id=$1 AND project_id=$2 AND thread_id=$3 AND id=$4 AND NOT complete AND ${editable}`,
        [
            user,
            key.project,
            key.thread,
            key.turn,
            reply.answer,
            JSON.stringify(reply.changes),
            reply.question,
            reply.complete,
        ],
    );
}
export async function listChats(user: string, project: string, offset: number) {
    const { rows } = await pool.query(
        `SELECT thread_id AS id,(array_agg(left(prompt,90) ORDER BY seq))[1] AS title,
        max(updated_at) AS updated, count(*)::int AS turns FROM uml_chat_turn
        WHERE user_id=$1 AND project_id=$2 AND ${editable} GROUP BY thread_id
        ORDER BY updated DESC,thread_id LIMIT 31 OFFSET $3`,
        [user, project, offset],
    );
    return { items: rows.slice(0, 30), hasMore: rows.length > 30 };
}
export async function readChat(user: string, project: string, thread: string, offset: number) {
    // Read newest turns first. Page large transcripts below the function response size.
    const { rows } = await pool.query(
        `SELECT id,prompt,answer,changes,question,base,scope,complete FROM uml_chat_turn
        WHERE user_id=$1 AND project_id=$2 AND thread_id=$3 AND ${editable} ORDER BY seq DESC LIMIT 21 OFFSET $4`,
        [user, project, thread, offset],
    );
    const items: SavedTurn[] = [];
    let size = 0;
    for (const row of rows) {
        size += Buffer.byteLength(JSON.stringify(row));
        if (items.length && (size > 3_000_000 || items.length >= 20)) break;
        items.push(row);
    }
    return { items, hasMore: items.length < rows.length };
}
