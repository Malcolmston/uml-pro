import { AccountTab } from "./AccountTab";
import { Brand } from "./Page";

export const Header = ({ tabs }: { tabs: [label: string, href: string][] }) => (
    <header className="site-header">
        <div className="site-header-inner">
            <Brand />
            <nav aria-label="Main" className="site-nav">
                {tabs.map(([label, href]) => (
                    <a key={href} href={href} aria-current={href === location.pathname ? "page" : undefined}>{label}</a>
                ))}
            </nav>
            <div className="account-nav"><AccountTab /></div>
        </div>
    </header>
);
