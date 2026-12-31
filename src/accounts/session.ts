import { getSessionCookie } from "better-auth/cookies";
import type { makeAuth } from "./auth";

// An absent session cookie is enough to reject; a present one is never proof of auth.
// Always verify its signature and current database session through Better Auth.
export function sessionCheck(auth: ReturnType<typeof makeAuth>) {
    return async (headers: Headers) => {
        if (!getSessionCookie(headers)) return null;
        return auth.api.getSession({ headers, query: { disableCookieCache: true } });
    };
}
