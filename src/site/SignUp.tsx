import { useEffect, useState } from "react";
import { account } from "@/accounts/client";
import { Field } from "@/components/Field";
import { Input } from "@/components/ui/input";
import { AccountPage } from "./AccountPage";
import { GoogleButton } from "./GoogleButton";
import { AppleButton } from "./AppleButton";
import { postSignInPath, signInPath } from "./post-signin";

const next = postSignInPath(location.search);

// makes an account, or asks for what Google doesn't tell us after someone's first sign-in with it
export function SignUp() {
    const { data: session, isPending } = account.useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const finishing = !!session && !session.user.username;
    useEffect(() => { if (!isPending && session?.user.username && !busy) location.replace(next); }, [session, isPending, busy]);

    const save = async (data: FormData) => {
        setBusy(true);
        const username = String(data.get("username")).trim();
        const age = Number(data.get("age"));
        const { error } = finishing
            ? await account.updateUser({ username, age })
            // the server fills in the address, see accounts/auth.ts
            : await account.signUp.email({ name: String(data.get("name")), username, age, password: String(data.get("password")), email: "" });
        if (!error) return location.replace(next);
        setError(error.message ?? "That didn't work. Try again.");
        setBusy(false);
    };

    return (
        <AccountPage title={finishing ? "Finish your account" : "Create an account"} button={finishing ? "Finish" : "Create account"}
            text={finishing ? "Pick a username and tell us your age." : "Your projects are saved privately to your account."}
            busy={busy} error={error} onSubmit={save}
            after={!finishing && <>
                <GoogleButton onError={setError} callbackURL={next} />
                <AppleButton onError={setError} callbackURL={next} />
                <p className="mt-6 text-sm text-slate-600">Have an account? <a href={signInPath(next)} className="font-semibold text-slate-900 underline underline-offset-4">Sign in</a></p>
            </>}>
            {!finishing && <Field label="Name"><Input name="name" required maxLength={80} autoComplete="name" /></Field>}
            <Field label="Age"><Input name="age" type="number" inputMode="numeric" required min={13} max={120} /></Field>
            <Field label="Username"><Input name="username" required minLength={3} maxLength={30} pattern="\w+" title="Letters, numbers and underscores" autoComplete="username" autoCapitalize="none" spellCheck={false} /></Field>
            {!finishing && <Field label="Password"><Input name="password" type="password" required minLength={8} maxLength={128} placeholder="At least 8 characters" autoComplete="new-password" /></Field>}
        </AccountPage>
    );
}
