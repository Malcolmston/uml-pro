type Props = { checked: boolean; onChange: (checked: boolean) => void; label: string; color?: string };

export function Switch({ checked, onChange, label, color }: Props) {
    return (
        <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
            className="flex w-full items-center justify-between gap-3 rounded px-2 py-1 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <span style={{ color }}>{label}</span>
            <span className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${checked ? "bg-primary" : "bg-input"}`} style={checked ? { background: color } : undefined}>
                <span className={`size-4 rounded-full bg-background shadow transition-transform ${checked ? "translate-x-4" : ""}`} />
            </span>
        </button>
    );
}
