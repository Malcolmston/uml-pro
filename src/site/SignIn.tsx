import { useState } from "react";
import { account } from "@/accounts/client";
import { Field } from "@/components/Field";
import { Input } from "@/components/ui/input";
import { AccountPage } from "./AccountPage";
import { GoogleButton } from "./GoogleButton";

const requested = new URLSearchParams(location.search).get("next");
const next = requested && /^\/(dashboard|editor)(?:\?|$)/.test(requested) ? requested : "/dashboard";

const cameBack = new URLSearchParams(location.search).has("error"); // from Google

export function SignIn() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(cameBack ? "Google sign-in didn't work. Try again." : "");

    const signIn = async (data: FormData) => {
        setBusy(true);
        const { error } = await account.signIn.username({ username: String(data.get("username")).trim(), password: String(data.get("password")) });
        if (!error) return location.assign(next);
        setError(error.message ?? "That didn't work. Try again.");
        setBusy(false);
    };

    return (
        <AccountPage title="Sign in" text="Welcome back." button="Sign in" busy={busy} error={error} onSubmit={signIn}
            after={<>
                <GoogleButton onError={setError} callbackURL={next} />
                <p className="mt-6 text-sm text-slate-600">New here? <a href="/signup" className="font-semibold text-slate-900 underline underline-offset-4">Create an account</a></p>
            </>}>
            <Field label="Username"><Input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></Field>
            <Field label="Password"><Input name="password" type="password" required autoComplete="current-password" /></Field>
        </AccountPage>
    );
}
