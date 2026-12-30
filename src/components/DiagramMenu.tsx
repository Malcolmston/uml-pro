import * as ContextMenu from "@radix-ui/react-context-menu";
import type { ReactElement } from "react";

export type MenuItem = { label: string; onSelect: () => void; disabled?: boolean; danger?: boolean } | "separator";

// right-click menu around any single element
export function DiagramMenu({ items, children }: { items: MenuItem[]; children: ReactElement }) {
    return (
        <ContextMenu.Root>
            <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
            <ContextMenu.Portal>
                <ContextMenu.Content className="z-50 min-w-44 rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md">
                    {items.map((item, i) =>
                        item === "separator" ? (
                            <ContextMenu.Separator key={i} className="my-1 h-px bg-border" />
                        ) : (
                            <ContextMenu.Item key={item.label} disabled={item.disabled} onSelect={item.onSelect}
                                className={`cursor-default rounded-sm px-2 py-1.5 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent ${item.danger ? "text-destructive" : ""}`}>
                                {item.label}
                            </ContextMenu.Item>
                        ),
                    )}
                </ContextMenu.Content>
            </ContextMenu.Portal>
        </ContextMenu.Root>
    );
}
