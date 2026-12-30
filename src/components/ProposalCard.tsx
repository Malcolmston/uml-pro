import { faCheck, faXmark } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useMemo, useState } from "react";
import { applyChanges, type Step } from "@/assistant/changes";
import type { Change } from "@/assistant/schema";
import type { Saved } from "@/lib/saved";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";

const COLOR: Record<Step["tone"], string> = { add: "#15803D", edit: "#1D4ED8", delete: "#B91C1C" };
const SHOWN = 8; // lines of one change

type Props = { changes: Change[]; saved: Saved; onAnswer: (allowed: Change[]) => void };

// what the assistant wants to change; nothing happens until the person allows it
export function ProposalCard({ changes, saved, onAnswer }: Props) {
    const [off, setOff] = useState<number[]>([]);
    const steps = useMemo(() => applyChanges(saved, changes).steps, [saved, changes]);
    const chosen = changes.filter((_, i) => !off.includes(i));
    const works = steps.filter((s, i) => !s.error && !off.includes(i)).length;

    return (
        <section aria-label="Proposed changes" className="overflow-hidden rounded-lg border bg-background">
            <ul className="max-h-80 divide-y overflow-y-auto">
                {steps.map((step, i) => (
                    <li key={i} className="px-2 py-1.5">
                        {step.error || steps.length === 1
                            ? <p className="px-2 py-1 text-sm font-medium" style={{ color: COLOR[step.tone] }}>{step.title}</p>
                            : <Switch label={step.title} color={COLOR[step.tone]} checked={!off.includes(i)}
                                onChange={(on) => setOff(on ? off.filter((x) => x !== i) : [...off, i])} />}
                        {step.error && <p className="px-2 text-xs text-destructive">{step.error}</p>}
                        {step.lines.length > 0 && (
                            <ul className="px-2 pb-1 font-mono text-xs leading-5">
                                {step.lines.slice(0, SHOWN).map((l, at) => (
                                    <li key={at} className={`break-words ${l.sign === "-" ? "text-red-700" : "text-green-700"}`}>
                                        <span className="sr-only">{l.sign === "-" ? "removed" : "added"}</span>
                                        <span className={l.sign === "-" ? "line-through" : ""}>{l.text}</span>
                                    </li>
                                ))}
                                {step.lines.length > SHOWN && <li className="text-muted-foreground">and {step.lines.length - SHOWN} more</li>}
                            </ul>
                        )}
                    </li>
                ))}
            </ul>
            <div className="flex justify-end gap-2 border-t p-2">
                <Button size="sm" variant="outline" onClick={() => onAnswer([])}><FontAwesomeIcon icon={faXmark} /> Don't allow</Button>
                <Button size="sm" disabled={!works} onClick={() => onAnswer(chosen)} className="bg-violet-600 hover:bg-violet-700">
                    <FontAwesomeIcon icon={faCheck} /> {steps.length > 1 ? `Allow ${works} ${works === 1 ? "change" : "changes"}` : "Allow"}
                </Button>
            </div>
        </section>
    );
}
