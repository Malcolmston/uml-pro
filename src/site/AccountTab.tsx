import { account } from "@/accounts/client";

const style = "px-3 py-2 underline-offset-4 hover:underline";

// who is signed in, at the end of the tabs
export function AccountTab() {
    const { data: session, isPending } = account.useSession();
    if (isPending) return null;
    if (!session) return <a href="/signin" className={style}>Sign in</a>;

    const signOut = async () => {
        const { error } = await account.signOut();
        if (error) { alert("Sign out failed. Please try again."); return; }
        location.replace("/");
    };
    return (
        <>
            {session.user.username
                ? <a href="/account" aria-current={location.pathname==="/account"?"page":undefined} className="px-3 py-2 normal-case tracking-normal text-slate-600 font-semibold hover:underline">Account · {session.user.displayUsername ?? session.user.username}</a>
                : <a href="/account" className={style}>Account settings</a>}
            <button type="button" onClick={signOut} className={`${style} uppercase tracking-[0.15em]`}>Sign out</button>
        </>
    );
}
