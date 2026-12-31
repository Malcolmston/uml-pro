import { faBoxOpen, faFile, faFileImport, faRotateLeft, faRotateRight, faServer, faTag } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ReactNode } from "react";
import { NOTE_STYLE } from "@/lib/notes";
import { CODE_ICON, KIND_TOOLS, RELATION_TOOLS } from "@/lib/tools";
import type { Kind, Relation, UmlNote } from "@/lib/uml";

type ToolProps = { icon: IconDefinition; color: string; label: string; onClick: () => void; active?: boolean; disabled?: boolean };
const Tool = ({ icon, color, label, onClick, active, disabled }: ToolProps) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active}
        className="editor-tool">
        <span className="grid size-6 shrink-0 place-items-center rounded-md text-[13px] text-white" style={{ background: color }}>
            <FontAwesomeIcon icon={icon} />
        </span>
        {label}
    </button>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
    <section aria-label={title}>
        <h2 className="editor-tool-heading">{title}</h2>
        {children}
    </section>
);

type Props = {
    project: string;
    connecting?: Relation;
    canUndo: boolean;
    canRedo: boolean;
    hasClasses: boolean;
    isEmpty: boolean;
    onAdd: (kind: Kind) => void;
    onConnect: (type: Relation) => void;
    onGroup: (kind: "host" | "package" | "tag") => void;
    onNote: (kind: UmlNote["kind"]) => void;
    onImport: () => void;
    onCode: () => void;
    onUndo: () => void;
    onRedo: () => void;
    onNew: () => void;
};

export function Toolbar(p: Props) {
    return (
        <nav id="editor-tools" aria-label="Tools" className="editor-tools">
            <h2 className="editor-tools-title">Diagram tools</h2>
            <Section title="Add">
                {KIND_TOOLS.map((t) => <Tool key={t.kind} icon={t.icon} color={t.color} label={t.label} onClick={() => p.onAdd(t.kind)} />)}
            </Section>
            <Section title="Connect">
                {RELATION_TOOLS.map((t) => (
                    <Tool key={t.type} icon={t.icon} color={t.color} label={t.label} active={p.connecting === t.type} onClick={() => p.onConnect(t.type)} />
                ))}
            </Section>
            <Section title="Group">
                <Tool icon={faServer} color="#C2410C" label="Host" onClick={() => p.onGroup("host")} />
                <Tool icon={faBoxOpen} color="#0F766E" label="Package" onClick={() => p.onGroup("package")} />
            </Section>
            <Section title="Mark">
                {(["note", "error"] as const).map((kind) => (
                    <Tool key={kind} {...NOTE_STYLE[kind]} onClick={() => p.onNote(kind)} />
                ))}
                <Tool icon={faTag} color="#DB2777" label="Tag" onClick={() => p.onGroup("tag")} />
            </Section>
            <Section title="Code">
                <Tool icon={faFileImport} color="#2563EB" label="Import" onClick={p.onImport} />
                <Tool icon={CODE_ICON} color="#7C3AED" label="Generate" onClick={p.onCode} disabled={!p.hasClasses} />
            </Section>
            <Section title="Diagram">
                <Tool icon={faRotateLeft} color="#475569" label="Undo" onClick={p.onUndo} disabled={!p.canUndo} />
                <Tool icon={faRotateRight} color="#475569" label="Redo" onClick={p.onRedo} disabled={!p.canRedo} />
                <Tool icon={faFile} color="#16A34A" label="Clear canvas" onClick={p.onNew} disabled={p.isEmpty} />
            </Section>
        </nav>
    );
}
