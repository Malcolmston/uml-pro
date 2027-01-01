import { track } from "@/observability/interaction";
import { useMemo, useState } from "react";
import { reviewProposal } from "@/assistant/review";
import type { Saved } from "@/lib/saved";
import { DiagramPicture } from "./DiagramPicture";
import { Button } from "./ui/button";

export function DiagramProposal({
    input,
    base,
    current,
    extras,
    onApply,
    onUndo,
    onRetry,
}: {
    input: unknown;
    base: Saved;
    current: Saved;
    extras: boolean;
    onApply: (next: Saved) => Saved;
    onUndo: () => void;
    onRetry?: () => void;
}) {
    const [applied, setApplied] = useState<Saved>();
    const [preview, setPreview] = useState(false);
    const [decision, setDecision] = useState("");
    const review = useMemo(() => reviewProposal(base, input, extras), [base, input, extras]);
    if (decision)
        return (
            <p
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800"
            >
                {decision}
                {applied && applied.diagram === current.diagram && applied.offsets === current.offsets && (
                    <button
                        className="ml-3 underline"
                        onClick={() => {
                            onUndo();
                            setApplied(undefined);
                            setDecision("");
                        }}
                    >
                        Undo
                    </button>
                )}
            </p>
        );
    if (base.diagram !== current.diagram || base.offsets !== current.offsets)
        return (
            <div className="grid gap-2 text-sm">
                <p>The diagram has changed since this draft.</p>
                {onRetry && (
                    <Button size="sm" variant="outline" onClick={onRetry}>
                        Regenerate proposal
                    </Button>
                )}
            </div>
        );
    if (!review.saved)
        return (
            <div role="alert" className="grid gap-2 text-sm text-red-700">
                <p>{review.error} No changes applied.</p>
                {onRetry && (
                    <Button size="sm" variant="outline" onClick={onRetry}>
                        Regenerate proposal
                    </Button>
                )}
            </div>
        );
    return (
        <div className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
            <div className="flex items-center justify-between">
                <h3 className="font-semibold">Diagram preview</h3>
                <button
                    className="text-xs font-medium text-violet-700 hover:underline"
                    aria-pressed={preview}
                    onClick={() => setPreview((v) => !v)}
                >
                    {preview ? "Fit to panel" : "Actual size"}
                </button>
            </div>
            <div
                aria-label="Diagram preview"
                role="region"
                tabIndex={0}
                className={`diagram-grid min-w-0 rounded-lg border border-slate-100 p-3 ${preview ? "h-[min(42dvh,360px)] overflow-auto" : "grid h-40 place-items-center overflow-hidden"}`}
            >
                <DiagramPicture {...review.saved} className={preview ? "max-w-none" : "h-full max-h-32 w-full"} />
            </div>
            {review.skipped.length > 0 && (
                <details open={review.skipped.length <= 3} className="rounded-lg bg-amber-50 p-2 text-amber-950">
                    <summary className="cursor-pointer font-medium">
                        Skipped {review.skipped.length} {review.skipped.length === 1 ? "link" : "links"}
                    </summary>
                    <ul className="mt-1 grid gap-1 text-xs">
                        {review.skipped.map((reason, i) => (
                            <li key={i}>{reason}</li>
                        ))}
                    </ul>
                </details>
            )}
            <details open={review.steps.length <= 3}>
                <summary className="cursor-pointer font-medium">
                    Review {review.steps.length} {review.steps.length === 1 ? "change" : "changes"}
                    {review.steps.some((s) => s.tone === "delete") && (
                        <span className="ml-2 text-xs text-red-700">
                            {review.steps.filter((s) => s.tone === "delete").length} to delete
                        </span>
                    )}
                </summary>
                <div className="mt-2 grid gap-2">
                    {review.steps.map((step, i) => (
                        <div key={i}>
                            <p className={step.tone === "delete" ? "font-medium text-red-700" : "font-medium"}>
                                {step.title}
                            </p>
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
                </div>
            </details>
            <div className="flex gap-2">
                <Button
                    size="sm"
                    className="flex-1 rounded-lg"
                    onClick={() => {
                        setApplied(onApply(review.saved));
                        track("assistant.apply", { "changes.count": review.steps.length });
                        setDecision("Applied to diagram");
                    }}
                >
                    {review.skipped.length ? "Apply valid changes" : "Apply changes"}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                        track("assistant.dismiss");
                        setDecision("Proposal dismissed");
                    }}
                >
                    Dismiss
                </Button>
            </div>
        </div>
    );
}
