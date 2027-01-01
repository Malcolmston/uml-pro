import { Children, isValidElement, useState, type ComponentProps, type ReactNode } from "react";
import { controlName } from "@/observability/activity";
import { track } from "@/observability/interaction";
import * as Select from "@radix-ui/react-select";
import { cn } from "@/lib/utils";

type Props = Pick<
    ComponentProps<"button">,
    "id" | "className" | "style" | "aria-describedby" | "aria-label" | "disabled" | "children"
> & {
    value: string | number;
    onValueChange: (value: string) => void;
};

// Prefix option values so the empty string can represent "None" in the editor.
function choices(children: ReactNode): ReactNode {
    return Children.map(children, (child) => {
        if (!isValidElement<ComponentProps<"option">>(child)) return null;
        const { children: label, value, disabled } = child.props;
        if (child.type === "optgroup")
            return (
                <Select.Group>
                    <Select.Label className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                        {child.props.label}
                    </Select.Label>
                    {choices(label)}
                </Select.Group>
            );
        const text = Children.toArray(label).join("");
        return (
            <Select.Item
                value={"v:" + String(value ?? text)}
                textValue={text}
                disabled={disabled}
                className="flex min-h-8 cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-violet-50 data-[highlighted]:text-violet-900 data-[state=checked]:font-semibold"
            >
                <Select.ItemText>{label}</Select.ItemText>
                <Select.ItemIndicator aria-hidden className="text-violet-600">
                    ✓
                </Select.ItemIndicator>
            </Select.Item>
        );
    });
}
export function Choice({ value, onValueChange, children, className, disabled, ...props }: Props) {
    // A native modal dialog makes the rest of the document inert, including body portals.
    const [container, setContainer] = useState<HTMLDialogElement | null>(null);
    return (
        <Select.Root
            value={"v:" + value}
            onOpenChange={(open) => {
                // Radix can open on pointerdown or keyboard without firing click.
                if (open) track("ui.press", {
                    "ui.area": "menu",
                    "ui.control": controlName(props["aria-label"] ?? "", "combobox"),
                });
            }}
            onValueChange={(v) => {
                track("ui.select", { "ui.area": "menu", "ui.control": "option" });
                onValueChange(v.slice(2));
            }}
            disabled={disabled}
        >
            <Select.Trigger
                data-track-open=""
                {...props}
                ref={(el) => {
                    if (el) setContainer(el.closest("dialog"));
                }}
                className={cn(
                    "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 [&>span:first-child]:truncate",
                    className,
                )}
            >
                <Select.Value />
                <Select.Icon asChild>
                    <svg
                        width="14"
                        height="14"
                        className="shrink-0 opacity-65"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden
                    >
                        <path
                            d="m4 6 4 4 4-4"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </Select.Icon>
            </Select.Trigger>
            <Select.Portal container={container ?? undefined}>
                <Select.Content
                    position="popper"
                    sideOffset={5}
                    collisionPadding={10}
                    className="z-[200] max-h-[min(340px,var(--radix-select-content-available-height))] max-w-[calc(100vw-20px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
                >
                    <Select.ScrollUpButton className="grid place-items-center">⌃</Select.ScrollUpButton>
                    <Select.Viewport>{choices(children)}</Select.Viewport>
                    <Select.ScrollDownButton className="grid place-items-center">⌄</Select.ScrollDownButton>
                </Select.Content>
            </Select.Portal>
        </Select.Root>
    );
}
