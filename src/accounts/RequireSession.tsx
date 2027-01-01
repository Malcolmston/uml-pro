import { createContext, useContext, useEffect, type ReactNode } from "react";
import { identify } from "../observability/interaction";
import { account } from "./client";

const AccountId = createContext<string | null>(null);
export const useAccountId = () => useContext(AccountId);

export function RequireSession({ children }: { children: ReactNode }) {
    const { data: session, isPending, error, refetch } = account.useSession();
    useEffect(()=>{if(!isPending)identify(session?.user.id);},[session?.user.id,isPending]);
    useEffect(() => {
        if (!isPending && !session && !error) location.replace("/signin?next=" + encodeURIComponent(location.pathname + location.search));
    }, [isPending, session, error]);
    if (!session || isPending || error) return (
        <main className="grid min-h-screen place-items-center p-6" aria-live="polite">
            <div className="text-center">
                <h1 className="text-xl font-semibold">{error ? "Unable to verify your session" : "Checking your session…"}</h1>
                {error && <button className="mt-4 underline" onClick={() => refetch()}>Try again</button>}
            </div>
        </main>
    );
    return <AccountId.Provider key={session.user.id} value={session.user.id}>{children}</AccountId.Provider>;
}
