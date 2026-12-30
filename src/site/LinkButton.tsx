import type { ReactNode } from "react";

export const LinkButton = ({ href, outline, children }: { href: string; outline?: boolean; children: ReactNode }) => (
    <a href={href}
        className={`rounded-full border border-slate-900 px-5 py-2 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 ${
            outline ? "text-slate-900 hover:bg-slate-900 hover:text-white" : "bg-slate-900 text-white hover:bg-slate-700"}`}>
        {children}
    </a>
);
