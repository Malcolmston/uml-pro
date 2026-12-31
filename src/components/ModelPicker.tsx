import { useState } from "react";
import { faChevronDown, faCheck } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { modelFamily } from "@/billing/selection";
import type { BillingStatus, ModelOption } from "@/billing/plans";
import { Dialog } from "./Dialog";
import { Input } from "./ui/input";

const rate = (price: number) =>
    (price * 1_000_000).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 4,
    });
const windowSize = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function ModelPicker({
    billing,
    model,
    onSelect,
    busy,
}: {
    billing: BillingStatus;
    model?: ModelOption;
    onSelect: (id: string) => void;
    busy: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const groups = new Map<string, ModelOption[]>();
    if (open) {
        for (const item of billing.models) {
            const group = modelFamily(item.id);
            if (
                !`${group} ${item.name} ${item.id} ${item.reasoning ? "reasoning" : ""}`
                    .toLowerCase()
                    .includes(search.trim().toLowerCase())
            )
                continue;
            if (!groups.has(group)) groups.set(group, []);
            groups.get(group)!.push(item);
        }
    }
    const ordered = [...groups.keys()].sort(
        (a, b) =>
            Number(b === modelFamily(model?.id ?? "")) - Number(a === modelFamily(model?.id ?? "")) ||
            a.localeCompare(b),
    );
    return (
        <>
            <button
                type="button"
                aria-label={`Choose AI model, ${model?.name ?? "none available"}`}
                aria-haspopup="dialog"
                className="inline-flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-violet-50"
                disabled={busy}
                onClick={() => {
                    setSearch("");
                    setOpen(true);
                }}
            >
                <span className="truncate">{model?.name ?? "No models"}</span>
                <FontAwesomeIcon icon={faChevronDown} className="text-[10px] text-slate-500" />
            </button>
            {open && (
                <Dialog title="Choose a model" onClose={() => setOpen(false)}>
                    <Input
                        type="search"
                        aria-label="Search models"
                        placeholder="Search by model, family or provider"
                        autoFocus
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <p className="my-3 text-xs text-slate-600">
                        {billing.plan ? "Pro" : "Free · Economy models"} · Input and output rates per million tokens
                    </p>
                    <div key={search} className="max-h-[54dvh] overflow-y-auto overscroll-contain">
                        {!groups.size && <p className="p-4 text-sm">No matching models on this plan.</p>}
                        {ordered.map((family) => (
                            <section key={family} aria-label={family}>
                                <h3 className="sticky top-0 bg-background px-2 py-2 text-xs font-semibold text-slate-500">
                                    {family} · {groups.get(family)!.length}
                                </h3>
                                {groups
                                    .get(family)!
                                    .sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }))
                                    .map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            aria-pressed={item.id === model?.id}
                                            className="flex w-full items-center justify-between rounded-lg p-2.5 text-left hover:bg-slate-50 aria-pressed:bg-violet-50 aria-pressed:text-violet-900"
                                            onClick={() => {
                                                onSelect(item.id);
                                                setOpen(false);
                                            }}
                                        >
                                            <span className="grid gap-1">
                                                <span className="text-sm font-medium">{item.name}</span>
                                                <span className="text-xs text-slate-600">
                                                    {item.contextWindow
                                                        ? windowSize.format(item.contextWindow) + " context · "
                                                        : ""}
                                                    {item.reasoning && "Reasoning · "}
                                                    {rate(item.input)} in / {rate(item.output)} out
                                                </span>
                                            </span>
                                            {model?.id === item.id && (
                                                <FontAwesomeIcon icon={faCheck} className="text-violet-600" />
                                            )}
                                        </button>
                                    ))}
                            </section>
                        ))}
                    </div>
                </Dialog>
            )}
        </>
    );
}
