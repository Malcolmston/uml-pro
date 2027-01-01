import { expect, test } from "bun:test";
import { accountTag, authAction, cleanLog, controlName, identityInput } from "./activity";
import { bindAction, bindActor, requestAction, requestActor } from "./account";
import { scrubEvent } from "./privacy";

test("only approved labels survive dynamic UI text and API routes", () => {
    expect(controlName(" Apply changes ", "button")).toBe("apply changes");
    expect(controlName("Delete PRIVATE", "menuitem")).toBe("menuitem");
    expect(controlName("PRIVATE", "PRIVATE")).toBe("button");
    expect(authAction("https://umlpro.app/api/auth/passkey/verify-authentication?token=PRIVATE")).toBe(
        "passkey/verify-authentication",
    );
    expect(authAction("https://umlpro.app/api/auth/reset-password/PRIVATE")).toBeUndefined();
});

test("verified accounts match browser hashes and remain isolated across requests", async () => {
    const a = new Headers(),
        b = new Headers(),
        c = new Headers();
    bindActor(a, "PRIVATE");
    bindActor(b, "OTHER");
    bindAction(a, "save");
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identityInput("PRIVATE")));
    const actor = "uml_" + Buffer.from(bytes).toString("hex").slice(0, 32);
    expect(accountTag(requestActor(a))).toBe(actor);
    expect(requestActor(b)).not.toBe(actor);
    expect(requestActor(c)).toBeUndefined();
    expect(requestAction(a)).toBe("save");
    expect(requestAction(b)).toBeUndefined();
    expect(scrubEvent({ user: { email: "PRIVATE" } }, undefined, actor).user).toEqual({ id: actor });
    expect(scrubEvent({}, undefined, "PRIVATE").user).toBeUndefined();
    const log = cleanLog({
        level: "info",
        message: "api.response",
        attributes: {
            "app.event": "api.response",
            "app.route": "/api/projects?id=PRIVATE",
            "user.id": actor,
            "api.action": requestAction(a),
            "http.response.status_code": 200,
            "user.email": "PRIVATE",
            body: "PRIVATE",
            "project.role": "owner",
            "account.plan": 20,
        },
    });
    expect(log?.attributes).toMatchObject({
        "user.id": actor,
        "app.signed_in": true,
        "project.role": "owner",
        "account.plan": 20,
        "api.action": "save",
        "app.route": "/api/projects",
        "http.response.status_code": 200,
    });
    expect(JSON.stringify(log)).not.toContain("PRIVATE");
});

test("logs drop arbitrary messages, inputs, private labels and unverified identities", () => {
    const log = {
        level: "info" as const,
        message: "ui.press",
        attributes: {
            "app.event": "ui.press",
            "ui.control": "PRIVATE",
            "app.route": "/editor?project=PRIVATE",
            "user.id": "PRIVATE",
            "project.role": "PRIVATE",
            "ui.area": "assistant",
            "ui.enabled": false,
            "api.action": "PRIVATE",
            "changes.count": -1,
            prompt: "PRIVATE",
            diagram: "PRIVATE",
            "user.email": "PRIVATE",
        },
    };
    const result = cleanLog(log);
    expect(result?.attributes).toMatchObject({
        "app.route": "/editor",
        "app.signed_in": false,
        "ui.area": "assistant",
        "ui.enabled": false,
    });
    expect(result?.attributes).not.toHaveProperty("changes.count");
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
    expect(cleanLog({ ...log, message: "PRIVATE" })).toBeNull();
    expect(cleanLog({ ...log, message: "ui.change" })).toBeNull();
    expect(
        cleanLog({ ...log, attributes: { ...log.attributes, "ui.control": "send" } })?.attributes?.["ui.control"],
    ).toBe("send");
});
