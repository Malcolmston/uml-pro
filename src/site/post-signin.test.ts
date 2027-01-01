import { expect, test } from "bun:test";
import { postSignInPath, socialCallbacks, signupPath } from "./post-signin";

test("sign-in returns to the dashboard by default, not the landing page", () => {
    expect(postSignInPath("")).toBe("/dashboard");
    expect(postSignInPath("?next=/")).toBe("/dashboard");
});
test("only app-owned destinations are accepted", () => {
    for (const next of ["https://evil.example", "//evil.example", "/signout", "/dashboard/evil", "/dashboard\\evil.example"]) {
        expect(postSignInPath("?" + new URLSearchParams({ next }))).toBe("/dashboard");
    }
    expect(postSignInPath("?next=%2Fgallery%3Fid%3Dabc")).toBe("/gallery?id=abc");
    const next = "/editor?project=abc#details";
    expect(postSignInPath("?" + new URLSearchParams({ next }))).toBe(next);
    expect(postSignInPath(new URL(signupPath(next), "https://www.umlpro.app").search)).toBe(next);
});
test("social sign-in uses same-origin dashboard and preserves onboarding return path", () => {
    for (const origin of ["https://www.umlpro.app", "https://dev.umlpro.app", "http://localhost:3000"]) {
        const urls = socialCallbacks(origin, "/");
        expect(urls.callbackURL).toBe(origin + "/dashboard");
        expect(postSignInPath(new URL(urls.newUserCallbackURL).search)).toBe("/dashboard");
        expect(new URL(urls.errorCallbackURL).origin).toBe(origin);
        expect(new URL(urls.errorCallbackURL).searchParams.has("error")).toBe(true);
    }
});

import {needsRecentLogin,passkeyReauthPath,passkeyReturn} from "../accounts/passkeys";
test("passkey reauthentication returns to security and preserves its hash",()=>{
    const link=new URL(passkeyReauthPath(),"https://www.umlpro.app");
    expect(postSignInPath(link.search)).toBe(passkeyReturn);
    expect(link.searchParams.get("reauth")).toBe("passkey");
    expect(socialCallbacks(link.origin,passkeyReturn).callbackURL).toBe("https://www.umlpro.app/account#security");
    const date=new Date("2026-12-01T00:00:00Z");
    expect(needsRecentLogin(date,date.getTime()+86400000)).toBe(true);
    expect(needsRecentLogin(date.toISOString(),date.getTime()+1000)).toBe(false);
});
