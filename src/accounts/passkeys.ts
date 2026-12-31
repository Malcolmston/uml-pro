// Match Better Auth's session freshness policy on both sides. Server checks are authoritative.
export const freshAgeSeconds = 24 * 60 * 60;
export const passkeyReturn = "/account#security";
export function needsRecentLogin(createdAt: Date | string | undefined, now = Date.now()) {
    return !!createdAt && now - new Date(createdAt).getTime() >= freshAgeSeconds * 1000;
}
export function passkeyReauthPath() {
    return "/signin?" + new URLSearchParams({next: passkeyReturn, reauth: "passkey"});
}
