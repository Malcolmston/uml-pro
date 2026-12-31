import type { ReactNode } from "react";
import "./site.css";

export const Brand = () => <a href="/" className="brand" aria-label="UML Pro home"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>uml<span className="brand-accent">pro</span><span className="brand-dot">.</span></span></a>;

export const Page = ({ children }: { children: ReactNode }) => (
    <div className="site-shell">
        {children}
        <footer className="site-footer">
            <Brand />
            <nav aria-label="Footer"><a href="/">Home</a><a href="/dashboard">Workspace</a><a href="/editor?demo">Try demo</a></nav>
            <span className="text-sm text-slate-500">Design with clarity.</span>
        </footer>
    </div>
);
