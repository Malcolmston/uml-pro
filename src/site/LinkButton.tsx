import type { ReactNode } from "react";

export const LinkButton = ({ href, outline, children }: { href: string; outline?: boolean; children: ReactNode }) => (
    <a href={href} className={outline ? "site-button site-button-outline" : "site-button site-button-primary"}>{children}</a>
);
