import { faGoogle } from "@awesome.me/kit-ab2f5093a4/icons/classic/brands";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { account } from "@/accounts/client";
import { socialCallbacks } from "./post-signin";

// only there when the server has the keys for Google
export function GoogleButton({ onError, callbackURL = "/dashboard" }: { onError: (message: string) => void; callbackURL?: string }) {
    const [ready, setReady] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let mounted = true;
        fetch("/api/auth/options", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((o) => { if (mounted) setReady(o?.google === true); }).catch(() => {});
        return () => { mounted = false; };
    }, []);
    if (!ready) return null;

    const signIn = async () => {
        setBusy(true);
        try {
            const { error } = await account.signIn.social({ provider: "google", ...socialCallbacks(location.origin, callbackURL) });
            if (error) { onError(error.message ?? "Google sign-in didn't work. Try again."); setBusy(false); }
        } catch { onError("Google sign-in is unavailable. Try again."); setBusy(false); }
    };
    return (
        <button type="button" onClick={signIn} disabled={busy} aria-busy={busy}
            className="mt-4 w-full rounded-full border border-slate-900 px-5 py-2.5 text-sm font-semibold outline-none transition hover:bg-slate-900 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 disabled:opacity-60">
            <FontAwesomeIcon icon={faGoogle} /> {busy ? "Connecting to Google…" : "Continue with Google"}
        </button>
    );
}
