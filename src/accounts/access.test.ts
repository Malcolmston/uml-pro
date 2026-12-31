import { test, expect } from "bun:test";
import { protectedPage, authenticatedChat } from "./access";

const request = (path: string, method = "GET") => new Request("https://www.umlpro.app" + path, { method });
const signedOut = async () => null;
const signedIn = async () => ({ user: { id: "user" } });
test("dashboard and project editor require a session, demo remains public", async () => {
    for (const [page, url] of [["account", "/account"], ["dashboard", "/dashboard?new"], ["editor", "/editor?project=abc"], ["editor", "/editor?demo&project=abc"]] as const) {
        const denied = await protectedPage(request(url), page, "private", signedOut);
        expect(denied.status).toBe(302);
        expect(denied.headers.get("location")).toBe("/signin?next=" + encodeURIComponent(url));
        expect(await denied.text()).not.toContain("private");
        const allowed = await protectedPage(request(url), page, "private", signedIn);
        expect(await allowed.text()).toBe("private");
        expect(allowed.headers.get("cache-control")).toContain("no-store");
    }
    expect((await protectedPage(request("/editor?demo"), "editor", "demo", signedOut)).status).toBe(200);
});
test("auth errors fail closed and chat is not available anonymously", async () => {
    const broken = async () => { throw new Error("Unavailable"); };
    expect((await protectedPage(request("/dashboard"), "dashboard", "private", broken)).status).toBe(503);
    let called = false;
    const handler = async () => { called = true; return new Response("ok"); };
    expect((await authenticatedChat(request("/api/chat", "POST"), signedOut, handler)).status).toBe(401);
    expect(called).toBe(false);
    expect((await authenticatedChat(request("/api/chat", "POST"), signedIn, handler)).status).toBe(200);
});
