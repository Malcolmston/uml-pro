/** Only app-owned destinations may survive the authentication round trip. */
export function postSignInPath(search: string): string {
    const next = new URLSearchParams(search).get("next");
    return next && /^\/(dashboard|editor|account|gallery)(?:\?|#|$)/.test(next) ? next : "/dashboard";
}

export function signupPath(next: string): string {
    return "/signup?" + new URLSearchParams({ next }).toString();
}

export function signInPath(next: string): string {
    return "/signin?" + new URLSearchParams({ next }).toString();
}

export function socialCallbacks(origin: string, next: string) {
    const destination = postSignInPath("?" + new URLSearchParams({ next }));
    return {
        callbackURL: new URL(destination, origin).href,
        newUserCallbackURL: new URL(signupPath(destination), origin).href,
        errorCallbackURL: new URL(signInPath(destination) + "&error=social", origin).href,
    };
}
