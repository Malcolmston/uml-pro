import type { FormEvent, ReactNode } from "react";
import { Header } from "./Header";
import { Page } from "./Page";

type Props = { title: string; text: string; button: string; busy: boolean; error: string; onSubmit: (data: FormData) => void; children: ReactNode; after?: ReactNode };

// the sheet with the form to sign in or make an account
export function AccountPage({ title, text, button, busy, error, onSubmit, children, after }: Props) {
    const submit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
    };
    return (
        <Page>
            <Header tabs={[["Home", "/"], ["Dashboard", "/dashboard"]]} />
            <main className="mx-auto w-full max-w-md px-6 pb-12">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_18px_40px_rgba(15,23,42,0.08)] sm:p-10">
                    <h1 className="text-3xl font-semibold text-balance">{title}</h1>
                    <p className="mt-3 text-slate-600">{text}</p>
                    <form onSubmit={submit} className="mt-6 grid gap-4">
                        {children}
                        <p role="alert" className="text-sm font-semibold text-red-700 empty:hidden">{error}</p>
                        <button type="submit" disabled={busy}
                            className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white outline-none transition hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 disabled:opacity-60">
                            {button}
                        </button>
                    </form>
                    {after}
                </div>
            </main>
        </Page>
    );
}
