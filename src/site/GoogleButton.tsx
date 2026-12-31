import { faGoogle } from "@awesome.me/kit-ab2f5093a4/icons/classic/brands";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { account } from "@/accounts/client";

// only there when the server has the keys for Google
export function GoogleButton({ onError, callbackURL = "/dashboard" }: { onError: (message: string) => void; callbackURL?: string }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        fetch("/api/auth/options").then((r) => r.json()).then((o) => setReady(o.google), () => {});
    }, []);
    if (!ready) return null;

    const signIn = async () => {
        const { error } = await account.signIn.social({ provider: "google", callbackURL, newUserCallbackURL: "/signup", errorCallbackURL: "/signin" });
        if (error) onError(error.message ?? "Google sign-in didn't work. Try again.");
    };
    return (
        <button type="button" onClick={signIn}
            className="mt-4 w-full rounded-full border border-slate-900 px-5 py-2.5 text-sm font-semibold outline-none transition hover:bg-slate-900 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2">
            <FontAwesomeIcon icon={faGoogle} /> Continue with Google
        </button>
    );
}
