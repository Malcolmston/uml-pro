import type { ReactNode } from "react";

// the paper every page of the site is on
export const Page = ({ children }: { children: ReactNode }) => (
    <div className="flex min-h-screen flex-col bg-[#f7f3ea] font-[Arial,Helvetica,sans-serif] text-slate-900">
        {children}
        <footer className="mx-auto mt-auto flex w-full max-w-6xl flex-wrap justify-between gap-4 px-6 py-10 text-sm text-slate-600">
            <span className="font-semibold uppercase tracking-[0.2em]">UML Pro</span>
            <span className="flex gap-6">
                <a href="/" className="hover:underline">Home</a>
                <a href="/dashboard" className="hover:underline">Dashboard</a>
                <a href="/editor?demo" className="hover:underline">Demo</a>
            </span>
        </footer>
    </div>
);
