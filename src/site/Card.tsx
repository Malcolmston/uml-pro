import type { ReactNode } from "react";

type Props = { id: string; label: string; title: string; text: string; children?: ReactNode };

// one white sheet of the page
export const Card = ({ id, label, title, text, children }: Props) => (
    <section id={id} className="mx-auto w-full max-w-6xl scroll-mt-6 px-6 py-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_18px_40px_rgba(15,23,42,0.08)] sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">{label}</p>
            <h2 className="mt-3 text-3xl font-semibold text-balance">{title}</h2>
            <p className="mt-4 max-w-3xl text-slate-600">{text}</p>
            {children}
        </div>
    </section>
);
