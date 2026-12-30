import { AccountTab } from "./AccountTab";

// the name and the folder tabs at the top of a page
export const Header = ({ tabs }: { tabs: [label: string, href: string][] }) => (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
        <a href="/" className="text-lg font-semibold uppercase tracking-[0.2em]">UML Pro</a>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em]">
            {tabs.map(([label, href]) => (
                <a key={href} href={href} aria-current={href === location.pathname ? "page" : undefined}
                    className="rounded-t-xl border border-b-0 border-slate-900/20 bg-white px-3 py-2 shadow-[0_-4px_8px_rgba(15,23,42,0.08)] transition hover:-translate-y-0.5 hover:border-slate-900/40 aria-[current=page]:bg-slate-900 aria-[current=page]:text-white sm:px-4">
                    {label}
                </a>
            ))}
            <AccountTab />
        </nav>
    </header>
);
