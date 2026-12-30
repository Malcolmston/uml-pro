import { useId, type ReactElement, cloneElement } from "react";
import { Label } from "./ui/label";

// a label above one input, with a line of help under it
export function Field({ label, help, children }: { label: string; help?: string; children: ReactElement<{ id?: string; "aria-describedby"?: string }> }) {
    const id = useId();
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            {cloneElement(children, { id, ...(help ? { "aria-describedby": `${id}-help` } : {}) })}
            {help && <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>}
        </div>
    );
}
