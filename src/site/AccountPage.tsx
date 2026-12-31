import type { FormEvent, ReactNode } from "react";
import { Header } from "./Header";
import { Page } from "./Page";

type Props = { title: string; text: string; button: string; busy: boolean; error: string; onSubmit: (data: FormData) => void; children: ReactNode; after?: ReactNode };

export function AccountPage({ title, text, button, busy, error, onSubmit, children, after }: Props) {
    const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); };
    return (
        <Page>
            <Header tabs={[["Home", "/"], ["Demo", "/editor?demo"]]} />
            <main className="auth-layout">
                <aside className="auth-aside">
                    <div className="auth-art" aria-hidden="true"><span>Project</span><i/><span>Diagram</span><i/><span>Class</span></div>
                    <div><h2>Build a better blueprint.</h2><p>Your own space for software architecture, code and ideas.</p></div>
                </aside>
                <div className="auth-form">
                    <h1>{title}</h1><p>{text}</p>
                    <form onSubmit={submit} className="mt-8 grid gap-5">
                        {children}
                        <p role="alert" className="text-sm font-semibold text-red-700 empty:hidden">{error}</p>
                        <button type="submit" disabled={busy} className="site-button site-button-primary w-full">{busy ? "Please wait…" : button}</button>
                    </form>
                    {after}
                </div>
            </main>
        </Page>
    );
}
