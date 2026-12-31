import { useMemo, useState } from "react";
import { reviewProposal } from "@/assistant/review";
import type { Saved } from "@/lib/saved";
import { Button } from "./ui/button";

export function DiagramProposal({
    input,
    base,
    current,
    extras,
    onApply,
}: {
    input: unknown;
    base: Saved;
    current: Saved;
    extras: boolean;
    onApply: (next: Saved) => void;
}) {
    const [decision, setDecision] = useState("");
    const review = useMemo(() => reviewProposal(base, input, extras), [base, input, extras]);
    if (decision)
        return (
            <p role="status" className="text-sm font-medium text-violet-800">
                {decision}
            </p>
        );
    if (base.diagram !== current.diagram || base.offsets !== current.offsets)
        return <p className="text-sm">The diagram changed. Ask for an updated proposal.</p>;
    if (!review.saved)
        return (
            <p role="alert" className="text-sm text-red-700">
                {review.error} No changes applied.
            </p>
        );
    return (
        <div className="grid gap-3 rounded-xl border bg-white p-3 text-sm">
            <h3 className="font-semibold">Review diagram changes</h3>
            {review.steps.map((step, i) => (
                <div key={i}>
                    <p className={step.tone === "delete" ? "font-medium text-red-700" : "font-medium"}>{step.title}</p>
                    {step.lines.map((l, j) => (
                        <p
                            key={j}
                            className={`font-mono text-xs ${l.sign === "+" ? "text-emerald-700" : "text-red-700"}`}
                        >
                            {l.sign} {l.text}
                        </p>
                    ))}
                </div>
            ))}
            <div className="flex gap-2">
                <Button
                    size="sm"
                    onClick={() => {
                        onApply(review.saved);
                        setDecision("Applied to diagram · Undo available in Tools");
                    }}
                >
                    Apply changes
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDecision("Proposal dismissed")}>
                    Dismiss
                </Button>
            </div>
        </div>
    );
}
