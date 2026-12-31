/** Integration tests against the isolated development database only. */
import { pool, auth } from "../src/accounts/server";
import { databaseUrlFor } from "../src/accounts/database-config";
import { projects } from "../src/projects/route";
import { blankSnapshot } from "../src/projects/contracts";
if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "development" ||
    databaseUrlFor(process.env) !== process.env.UMLDEV_DATABASE_URL
)
    throw Error("Use only the isolated development database.");
const origin = "https://dev.umlpro.app",
    ids: string[] = [];
const check = (ok: boolean, label: string) => {
    if (!ok) throw Error(label);
    console.log("PASS " + label);
};
async function signup() {
    const username = "projectqa_" + crypto.randomUUID().slice(0, 8);
    const r = await auth.handler(
        new Request(origin + "/api/auth/sign-up/email", {
            method: "POST",
            headers: { origin, host: "dev.umlpro.app", "content-type": "application/json" },
            body: JSON.stringify({
                name: "Project smoke test",
                username,
                age: 30,
                password: crypto.randomUUID(),
                email: "",
            }),
        }),
    );
    if (!r.ok) throw Error("Creating isolated test user failed (" + r.status + ")");
    const data = await r.json();
    ids.push(data.user.id);
    return {
        username,
        cookie: r.headers
            .getSetCookie()
            .map((c) => c.split(";")[0])
            .join("; "),
    };
}
async function request(cookie: string, query = "", body?: unknown) {
    return projects(
        new Request(origin + "/api/projects" + query, {
            method: body === undefined ? "GET" : "POST",
            headers: { origin, host: "dev.umlpro.app", cookie, "content-type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
        }),
    );
}
try {
    const a = await signup(),
        b = await signup();
    check((await request("")).status === 401, "anonymous list denied");
    const initial = {
        action: "create",
        clientId: "first",
        name: "Initial diagram",
        description: "QA",
        snapshot: blankSnapshot,
    };
    let r = await request(a.cookie, "", initial);
    check(r.status === 201, "create account-scoped cloud project");
    const draft = await r.json(),
        id = draft.id;
    check((await request(b.cookie, "?id=" + id)).status === 404, "different account cannot read an unshared project");
    const duplicate = await (await request(a.cookie, "", initial)).json();
    check(duplicate.id === id, "repeated legacy import is idempotent");
    const separate = await (await request(b.cookie, "", initial)).json();
    check(separate.id !== id, "same legacy ID never crosses accounts");
    r = await request(a.cookie, "", { action: "invite", id, username: b.username, role: "viewer" });
    check(r.ok, "owner can share privately");
    check((await request(b.cookie, "?id=" + id)).ok, "invited viewer can read");
    const edit = {
        action: "save",
        id,
        revision: 1,
        snapshot: {
            ...blankSnapshot,
            diagram: { ...blankSnapshot.diagram, nodes: [{ id: "Example", kind: "class", level: 0 }] },
        },
    };
    check((await request(b.cookie, "", edit)).status === 403, "viewer cannot edit");
    check((await request(b.cookie, "?id=" + id + "&history")).status === 403, "private history owner-only");
    check(
        (await request(a.cookie, "", { action: "invite", id, username: b.username, role: "editor" })).ok,
        "owner upgrades collaborator",
    );
    r = await request(b.cookie, "", edit);
    check(r.ok, "editor can write");
    const updated = await r.json();
    check(updated.revision === 2, "revision increments on save");
    check((await request(a.cookie, "", edit)).status === 409, "stale revision cannot overwrite");
    check((await request(b.cookie, "", { action: "publish", id })).status === 403, "editor cannot publish");
    const pub = await (await request(a.cookie, "", { action: "publish", id })).json();
    check(
        (await request("", "", { action: "publicRead", token: pub.token })).ok,
        "public link reads only current diagram",
    );
    check((await request(a.cookie, "", { action: "unpublish", id })).ok, "owner can revoke public link");
    check(
        (await request("", "", { action: "publicRead", token: pub.token })).status === 404,
        "revoked public link fails",
    );
    check((await request(a.cookie, "", { action: "revoke", id, username: b.username })).ok, "owner revokes editor");
    check((await request(b.cookie, "?id=" + id)).status === 404, "revoked collaborator cannot read");
    r = await request(a.cookie, "", { action: "restore", id, revision: 2, version: 1 });
    check(r.ok && (await r.json()).snapshot.diagram.nodes.length === 0, "restore creates new version");
    check((await request(a.cookie, "", { action: "delete", id, revision: 3 })).ok, "owner soft deletes");
    check((await request(a.cookie, "?id=" + id)).status === 404, "removed project unavailable");
    check((await request(a.cookie, "", { action: "undelete", id })).ok, "undo removes deletion marker");
    check((await request(a.cookie, "?id=" + id)).ok, "restored project available");
    const list = await (await request(a.cookie)).json();
    check(list.projects.length === 1 && !list.projects[0].snapshot, "workspace list excludes diagram payloads");
    // Public fixtures must stay on the local test server.
    if (new URL(process.env.UMLDEV_DATABASE_URL!).hostname === "localhost") {
        const uid = ids[0]!;
        const getUsage = async () => (await request(a.cookie, "?usage")).json();
        const make = (n: string, listed = false) =>
            request(a.cookie, "", { ...initial, name: "Sample " + n, clientId: n, listed });
        check(
            list.usage.privateCount === 1 && list.usage.limit === 100000000 && list.usage.bytes > 0,
            "free quota and correct project count",
        );
        const unlisted = await (await request(a.cookie, "", { action: "publish", id })).json();
        check((await request("", "?gallery&id=" + id)).status === 404, "a link is not a gallery listing");
        await Promise.all([make("two"), make("three"), make("four")]);
        const race = await Promise.all([make("five"), make("six")]);
        check(
            race
                .map((r) => r.status)
                .sort()
                .join(",") === "201,422",
            "concurrent last-slot creation",
        );
        const listed = await (await make("gallery", true)).json();
        check(listed.listed === true, "sixth project can be explicitly public");
        check(
            (await request(a.cookie, "", { action: "visibility", id: listed.id, revision: 1, listed: false }))
                .status === 422,
            "public to private checks slots",
        );
        const browse = async () => (await request("", "?gallery&q=" + a.username)).json();
        let results = await browse();
        check(
            results.items.length === 1 && results.items[0].id === listed.id && !results.items[0].snapshot,
            "anonymous gallery excludes private and unlisted",
        );
        const sample = {
            ...blankSnapshot,
            diagram: {
                ...blankSnapshot.diagram,
                nodes: [
                    {
                        id: "Store",
                        kind: "class",
                        level: 0,
                        fields: [{ name: "books", access: "private", type: "List" }],
                    },
                    { id: "Book", kind: "class", level: 1 },
                ],
                links: [{ type: "association", from: "Store", to: "Book" }],
            },
        };
        const saved = await request(a.cookie, "", { action: "save", id: listed.id, revision: 1, snapshot: sample });
        check(saved.ok, "public project accepts new revisions");
        const sorted = await (await request("", "?gallery&sort=classes&q=" + a.username)).json();
        check(
            sorted.items[0].edges[0].join(",") === "0,1" && sorted.items[0].preview[0].fields[0] === "− books",
            "gallery preview uses real edges and field visibility",
        );
        const doc = await (await request("", "?gallery&id=" + listed.id)).json();
        check(
            doc.author === a.username && doc.snapshot && !doc.owner_id && !doc.clientId,
            "read-only gallery detail has no internal account metadata",
        );
        check(
            (await request(b.cookie, "", { action: "visibility", id, revision: 3, listed: true })).status === 404,
            "other users cannot list a private project",
        );
        check(
            (await request(a.cookie, "", { action: "visibility", id, revision: 3, listed: true })).ok,
            "owner lists project",
        );
        check(
            (await request(a.cookie, "", { action: "visibility", id, revision: 4, listed: false })).ok,
            "owner makes project private",
        );
        check(
            (await request("", "", { action: "publicRead", token: unlisted.token })).status === 404,
            "making private revokes sharing links",
        );
        check((await request(a.cookie, "", { action: "delete", id: listed.id, revision: 2 })).ok, "delete public");
        check(
            (await request(a.cookie, "", { action: "undelete", id: listed.id })).status === 422,
            "restore cannot exceed private quota",
        );
        check((await browse()).items.length === 0, "deleted projects disappear from gallery");
        const usage = await getUsage();
        await pool.query("INSERT INTO uml_storage_override(user_id,limit_bytes) VALUES($1,$2)", [uid, usage.bytes]);
        check((await make("over", true)).status === 422, "public projects share owner's byte limit");
        await request(a.cookie, "", { action: "invite", id, username: b.username, role: "editor" });
        check(
            (await request(b.cookie, "", { ...edit, revision: 5 })).status === 422,
            "collaborator save charges owner",
        );
        check(
            (await request(a.cookie, "", { action: "restore", id, revision: 5, version: 2 })).status === 422,
            "version restore checks storage",
        );
        check(
            (
                await request(a.cookie, "", {
                    action: "rename",
                    id,
                    revision: 5,
                    name: "Much longer than the initial title",
                    description: "Project",
                })
            ).status === 422,
            "rename checks storage",
        );
        check((await getUsage()).bytes === usage.bytes, "rejected writes leave bytes unchanged");
        await pool.query("DELETE FROM uml_storage_override WHERE user_id=$1", [uid]);
        await pool.query(
            "INSERT INTO uml_billing_account(user_id,plan,paid_start,paid_end) VALUES($1,20,now()-interval '1 day',now()+interval '2 days')",
            [uid],
        );
        check(
            (await getUsage()).limit === 1e9 && (await getUsage()).privateLimit === null,
            "Plus removes the private count limit",
        );
        check((await request(a.cookie, "", { action: "undelete", id: listed.id })).ok, "paid restores are private");
        await pool.query(
            "INSERT INTO uml_project(id,owner_id,client_id,name,snapshot) SELECT gen_random_uuid(),$1,'bulk-'||i,'Bulk project',$2::jsonb FROM generate_series(1,201) i",
            [uid, JSON.stringify(blankSnapshot)],
        );
        check((await make("many")).ok, "paid accounts can exceed 100 private projects");
        const beyond = await (await request(a.cookie, "?offset=200")).json();
        check(beyond.projects.length === 8 && !beyond.hasMore, "projects beyond the first 200 are reachable");
        await pool.query("UPDATE uml_billing_account SET paid_end=now()-interval '1 hour' WHERE user_id=$1", [uid]);
        check(
            (await getUsage()).privateCount === 208 && (await browse()).items.length === 0,
            "expiry preserves existing private projects",
        );
        check((await make("after")).status === 422, "expiry re-applies the private quota on new creates");
    }
} finally {
    for (const id of ids)
        await pool.query(
            "DELETE FROM uml_billing_account WHERE user_id=$1 AND stripe_customer IS NULL AND NOT EXISTS(SELECT 1 FROM uml_ai_period WHERE user_id=$1)",
            [id],
        );
    for (const id of ids) await pool.query('DELETE FROM "user" WHERE id=$1 AND name=$2', [id, "Project smoke test"]);
    await pool.end();
}
