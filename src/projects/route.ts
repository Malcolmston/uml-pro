import {bindAction} from "../observability/account";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool, verifiedSession } from "../accounts/server";
import { checkCapacity, LimitError } from "./limits";
import { documentBytes, lockOwner, storedBytes, workspaceUsage } from "./quota";
import { previewFields,previewEdges,forkSource, galleryPage, galleryProject } from "./gallery";
import { listChats, readChat } from "../assistant/history-store";
import { transaction } from "../billing/store";
import {
    projectCommand,
    canEdit,
    type Role,
    type CloudProject,
    type ProjectDocument,
    type ProjectCommand,
} from "./contracts";
import type { Saved } from "../lib/saved";
const reply = (value: unknown, status = 200) =>
    Response.json(value, {
        status,
        headers: { "Cache-Control": "private, no-store", Vary: "Cookie", "Referrer-Policy": "no-referrer" },
    });
const fail = (message: string, status: number) => reply({ error: message }, status);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Row = {
    id: string;
    owner_id: string;
    client_id: string;
    name: string;
    description: string;
    revision: number;
    updated_at: Date;
    deleted_at: Date | null;
    public_hash: string | null;
    listed: boolean;
    bytes: string;
    snapshot: Saved;
    role: Role;
};
function metadata(p: Row): CloudProject {
    const { nodes = [], notes = [] } = p.snapshot.diagram;
    return {
        id: p.id,
        listed: p.listed,
        ...(p.role === "owner" ? { clientId: p.client_id, published: !!p.public_hash } : {}),
        name: p.name,
        description: p.description,
        revision: p.revision,
        updated: new Date(p.updated_at).getTime(),
        role: p.role,
        classes: nodes.length,
        errors: notes.filter((n) => n.kind === "error").length,
    };
}
const document = (p: Row): ProjectDocument => ({ ...metadata(p), snapshot: p.snapshot });
const accessQuery =
    "SELECT p.*," +
    storedBytes +
    " AS bytes,CASE WHEN p.owner_id=$1 THEN 'owner' ELSE m.role END AS role FROM uml_project p LEFT JOIN uml_project_member m ON m.project_id=p.id AND m.user_id=$1 WHERE (p.owner_id=$1 OR m.user_id=$1)";
async function revision(db: PoolClient, p: Row) {
    await db.query(
        "INSERT INTO uml_project_version(project_id,revision,snapshot,name,description) VALUES($1,$2,$3,$4,$5)",
        [p.id, p.revision, JSON.stringify(p.snapshot), p.name, p.description],
    );
    await db.query("DELETE FROM uml_project_version WHERE project_id=$1 AND revision<=$2-30", [p.id, p.revision]);
}
async function command(user: string, c: Exclude<ProjectCommand, { action: "publicRead" }>) {
    return transaction(async (db) => {
        if (c.action === "deleteChat") {
            await db.query("DELETE FROM uml_chat_turn WHERE user_id=$1 AND project_id=$2 AND thread_id=$3", [
                user,
                c.id,
                c.thread,
            ]);
            return reply({ ok: true });
        }
        if (c.action === "star") {
            const project = await db.query(
                "SELECT id FROM uml_project WHERE id=$1 AND listed AND deleted_at IS NULL FOR UPDATE",
                [c.id],
            );
            if (!project.rowCount) return fail("This project is no longer public.", 404);
            await db.query(
                c.starred
                    ? "INSERT INTO uml_project_star(project_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING"
                    : "DELETE FROM uml_project_star WHERE project_id=$1 AND user_id=$2",
                [c.id, user],
            );
            const count = await db.query("SELECT count(*)::int AS stars FROM uml_project_star WHERE project_id=$1", [
                c.id,
            ]);
            return reply({ starred: c.starred, stars: count.rows[0].stars });
        }
        if (c.action === "create" || c.action === "fork") {
            // Lock the published revision before the destination owner, in the same order as saves.
            const source =
                c.action === "fork"
                    ? (
                          await db.query<Row>(
                              "SELECT id,snapshot,revision FROM uml_project WHERE id=$1 AND listed AND deleted_at IS NULL FOR SHARE",
                              [c.id],
                          )
                      ).rows[0]
                    : undefined;
            if (c.action === "fork" && !source) return fail("This project is no longer public.", 404);
            const clientId = source ? "fork:" + c.clientId : c.clientId;
            // Serializes owner creations; a retry/legacy import returns the first copy, never overwrites.
            await lockOwner(db, user);
            const existed = (
                await db.query<Row>("SELECT *, 'owner' AS role FROM uml_project WHERE owner_id=$1 AND client_id=$2", [
                    user,
                    clientId,
                ])
            ).rows[0];
            if (existed)
                return existed.deleted_at
                    ? fail("This project was previously deleted.", 409)
                    : reply(document(existed));
            if (c.action === "fork" && source?.revision !== c.revision)
                return fail("This project changed. Refresh the gallery before forking it.", 409);
            const data = JSON.stringify(c.action === "create" ? c.snapshot : source!.snapshot);
            const bytes = await documentBytes(db, c.name, c.description, data);
            checkCapacity(await workspaceUsage(user, db), bytes, !c.listed);
            const p = (
                await db.query<Row>(
                    "INSERT INTO uml_project(id,owner_id,client_id,name,description,snapshot,listed,storage_bytes,forked_from) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *, 'owner' AS role",
                    [
                        randomUUID(),
                        user,
                        clientId,
                        c.name,
                        c.description,
                        data,
                        c.listed === true,
                        bytes,
                        source?.id ?? null,
                    ],
                )
            ).rows[0]!;
            await revision(db, p);
            return reply(document(p), 201);
        }
        const p = (await db.query<Row>(accessQuery + " AND p.id=$2 FOR UPDATE OF p", [user, c.id])).rows[0];
        if (!p) return fail("Project not found.", 404);
        await lockOwner(db, p.owner_id);
        if (c.action === "undelete") {
            if (p.role !== "owner") return fail("Project not found.", 404);
            if (p.deleted_at) {
                checkCapacity(await workspaceUsage(user, db), Number(p.bytes), true);
                await db.query(
                    "UPDATE uml_project SET deleted_at=NULL,updated_at=now(),public_hash=NULL,listed=false WHERE id=$1",
                    [p.id],
                );
            }
            return reply({ ok: true });
        }
        if (p.deleted_at) return fail("Project not found.", 404);
        if (!canEdit(p.role)) return fail("Read-only access.", 403);
        if (c.action !== "save" && p.role !== "owner") return fail("Only the owner can manage this project.", 403);
        if (c.action === "invite" || c.action === "revoke") {
            const member = (await db.query('SELECT id FROM "user" WHERE username=$1', [c.username.toLowerCase()]))
                .rows[0];
            if (!member || member.id === user) return fail("Choose another account with that username.", 404);
            if (c.action === "invite")
                await db.query(
                    "INSERT INTO uml_project_member(project_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(project_id,user_id) DO UPDATE SET role=excluded.role",
                    [p.id, member.id, c.role],
                );
            else await db.query("DELETE FROM uml_project_member WHERE project_id=$1 AND user_id=$2", [p.id, member.id]);
            return reply({ ok: true });
        }
        if (c.action === "publish" || c.action === "unpublish") {
            const token = c.action === "publish" ? randomBytes(32).toString("base64url") : null;
            await db.query("UPDATE uml_project SET public_hash=$2 WHERE id=$1", [p.id, token ? hash(token) : null]);
            return reply({ published: !!token, ...(token ? { token } : {}) });
        }
        if (p.revision !== c.revision)
            return fail("A newer version exists. Reload or keep your changes as a copy.", 409);
        if (c.action === "delete") {
            await db.query("UPDATE uml_project SET deleted_at=now(),public_hash=NULL,listed=false WHERE id=$1", [p.id]);
            return reply({ ok: true });
        }
        if (c.action === "visibility") {
            if (p.listed === c.listed) return reply(document(p));
            if (!c.listed) checkCapacity(await workspaceUsage(user, db), 0, true);
            // Invalidate stale editor saves on a visibility change and revoke all links on return to private.
            const next = (
                await db.query<Row>(
                    "UPDATE uml_project SET listed=$2, public_hash=CASE WHEN $2 THEN public_hash ELSE NULL END, revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *, 'owner' AS role",
                    [p.id, c.listed],
                )
            ).rows[0]!;
            await revision(db, next);
            return reply(document(next));
        }
        let name = p.name,
            description = p.description,
            snapshot = p.snapshot;
        if (c.action === "save") snapshot = c.snapshot;
        if (c.action === "rename") {
            name = c.name;
            description = c.description;
        }
        if (c.action === "restore") {
            const ver = (
                await db.query(
                    "SELECT snapshot,name,description FROM uml_project_version WHERE project_id=$1 AND revision=$2",
                    [p.id, c.version],
                )
            ).rows[0];
            if (!ver) return fail("Version not found.", 404);
            ({ name, description, snapshot } = ver);
        }
        const data = JSON.stringify(snapshot);
        const bytes = await documentBytes(db, name, description, data);
        const growth = bytes - Number(p.bytes);
        if (growth > 0) checkCapacity(await workspaceUsage(p.owner_id, db), growth, false);
        const updated = (
            await db.query<Row>(
                "UPDATE uml_project SET name=$2,description=$3,snapshot=$4,storage_bytes=$6,revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *, $5::text AS role",
                [p.id, name, description, data, p.role, bytes],
            )
        ).rows[0]!;
        await revision(db, updated);
        return reply(document(updated));
    });
}
async function boundedJson(req: Request) {
    if (!req.body || Number(req.headers.get("content-length")) > 500000) throw Error("Invalid request size");
    const r = req.body.getReader();
    let total = 0;
    const parts: Uint8Array[] = [];
    try {
        for (;;) {
            const { done, value } = await r.read();
            if (done) break;
            total += value.byteLength;
            if (total > 500000) {
                await r.cancel();
                throw Error("Too large");
            }
            parts.push(value);
        }
    } finally {
        r.releaseLock();
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        body.set(part, offset);
        offset += part.length;
    }
    return JSON.parse(new TextDecoder().decode(body));
}
export async function projects(req: Request) {
    const url = new URL(req.url);
    try {
        if (req.method === "POST") {
            if (req.headers.get("origin") !== url.origin) return fail("Invalid origin.", 403);
            if (!req.headers.get("content-type")?.startsWith("application/json")) return fail("Expected JSON.", 415);
            let parsed;
            try {
                parsed = projectCommand.safeParse(await boundedJson(req));
            } catch {
                return fail("Invalid or too-large project.", 400);
            }
            if (!parsed.success) return fail("Invalid project request.", 400);
            const c = parsed.data;
            bindAction(req.headers,c.action);
            if (c.action === "publicRead") {
                const p = (
                    await pool.query<Row>(
                        "SELECT *,'viewer' AS role FROM uml_project WHERE public_hash=$1 AND deleted_at IS NULL",
                        [hash(c.token)],
                    )
                ).rows[0];
                return p ? reply(document(p)) : fail("Sharing link not found.", 404);
            }
            const s = await verifiedSession(req.headers);
            if (!s) return fail("Sign in required.", 401);
            return await command(s.user.id, c);
        }
        if (req.method !== "GET") return fail("Method not allowed.", 405);
        const id = url.searchParams.get("id");
        if (url.searchParams.has("gallery")) {
            const user = (await verifiedSession(req.headers))?.user.id ?? null;
            const onlyStarred = url.searchParams.has("starred");
            if (onlyStarred && !user) return fail("Sign in to see your starred projects.", 401);
            if (url.searchParams.has("id")) {
                if (!id || !uuid.test(id)) return fail("Project not found.", 404);
                const doc = await galleryProject(id, user);
                return doc ? reply(doc) : fail("This project is no longer public.", 404);
            }
            const page = Number(url.searchParams.get("page") || 0);
            const q = (url.searchParams.get("q") ?? "").trim().replace(/^@/, "");
            if (!Number.isSafeInteger(page) || page < 0 || page > 1000000 || q.length > 100 || q.includes("\0"))
                return fail("Invalid search.", 400);
            return reply(await galleryPage(q, page, url.searchParams.get("sort") ?? "recent", user, onlyStarred));
        }
        const s = await verifiedSession(req.headers);
        if (!s) return fail("Sign in required.", 401);
        if (url.searchParams.has("chats")) {
            const thread = url.searchParams.get("thread");
            const offset = Number(url.searchParams.get("offset") || 0);
            if (
                !id ||
                !uuid.test(id) ||
                (thread !== null && !uuid.test(thread)) ||
                !Number.isSafeInteger(offset) ||
                offset < 0
            )
                return fail("Invalid history request.", 400);
            return reply(
                thread ? await readChat(s.user.id, id, thread, offset) : await listChats(s.user.id, id, offset),
            );
        }
        if (url.searchParams.has("usage")) return reply(await workspaceUsage(s.user.id));
        if (!id) {
            const offset = Number(url.searchParams.get("offset") || 0);
            if (!Number.isSafeInteger(offset) || offset < 0) return fail("Invalid page.", 400);
            const list = (
                await pool.query(
                    `SELECT p.id,p.client_id,p.owner_id,p.name,p.description,p.revision,p.updated_at,p.listed,${forkSource} AS source,${previewFields},` +
                        storedBytes +
                        " AS bytes,(p.public_hash IS NOT NULL) AS published,CASE WHEN p.owner_id=$1 THEN 'owner' ELSE m.role END AS role,jsonb_array_length(p.snapshot->'diagram'->'nodes') AS classes,(SELECT count(*) FROM jsonb_array_elements(COALESCE(p.snapshot->'diagram'->'notes','[]'::jsonb)) n WHERE n->>'kind'='error')::int AS errors FROM uml_project p LEFT JOIN uml_project_member m ON m.project_id=p.id AND m.user_id=$1 WHERE (p.owner_id=$1 OR m.user_id=$1) AND p.deleted_at IS NULL ORDER BY p.updated_at DESC,p.id LIMIT 201 OFFSET $2",
                    [s.user.id, offset],
                )
            ).rows;
            return reply({
                usage: offset === 0 ? await workspaceUsage(s.user.id) : undefined,
                hasMore: list.length > 200,
                projects: list.slice(0, 200).map((p) => ({
                    id: p.id,
                    listed: p.listed,
                    source: p.source,
                    thumbnail:{preview:p.preview,edges:previewEdges(p.preview,p.links)},
                    bytes: Number(p.bytes),
                    ...(p.role === "owner" ? { clientId: p.client_id, published: p.published } : {}),
                    name: p.name,
                    description: p.description,
                    revision: p.revision,
                    updated: new Date(p.updated_at).getTime(),
                    role: p.role,
                    classes: p.classes,
                    errors: p.errors,
                })),
            });
        }
        if (!uuid.test(id)) return fail("Project not found.", 404);
        const p = (await pool.query<Row>(accessQuery + " AND p.id=$2 AND p.deleted_at IS NULL", [s.user.id, id]))
            .rows[0];
        if (!p) return fail("Project not found.", 404);
        if (url.searchParams.has("history") || url.searchParams.has("members")) {
            if (p.role !== "owner") return fail("Only the owner can view this information.", 403);
            if (url.searchParams.has("history")) {
                const rows = (
                    await pool.query(
                        'SELECT revision,name,created_at AS "createdAt" FROM uml_project_version WHERE project_id=$1 ORDER BY revision DESC LIMIT 30',
                        [id],
                    )
                ).rows;
                return reply({ versions: rows });
            }
            const rows = (
                await pool.query(
                    'SELECT u.username,m.role FROM uml_project_member m JOIN "user" u ON u.id=m.user_id WHERE m.project_id=$1 ORDER BY u.username',
                    [id],
                )
            ).rows;
            return reply({ members: rows, published: !!p.public_hash, listed: p.listed, revision: p.revision });
        }
        return reply(document(p));
    } catch (e) {
        if (e instanceof LimitError) return fail(e.message, 422);
        console.error("Project request failed", e instanceof Error ? e.name : "unknown");
        return fail("Projects are temporarily unavailable.", 503);
    }
}
export default { fetch: projects };
