import { useState, type FormEvent } from "react";
import { saveNode } from "@/lib/edit";
import { isClassName, isPackage, problemWith, trimmed } from "@/lib/members";
import { readTags } from "@/lib/notes";
import { KIND_TOOLS } from "@/lib/tools";
import type { Diagram, Kind, UmlNode } from "@/lib/uml";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { MemberList } from "./MemberList";
import { Preview } from "./Preview";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Choice } from "./ui/select";

type Props = { node: UmlNode; isNew: boolean; diagram: Diagram; onSave: (node: UmlNode) => void; onClose: () => void };

export function ClassDialog({ node, isNew, diagram, onSave, onClose }: Props) {
    const [name, setName] = useState(node.id);
    const [kind, setKind] = useState(node.kind);
    const [stereotype, setStereotype] = useState(node.stereotype ?? "");
    const [host, setHost] = useState(node.host ?? "");
    const [pkg, setPkg] = useState(node.package ?? "");
    const [tags, setTags] = useState((node.tags ?? []).join(", "));
    const [constants, setConstants] = useState((node.constants ?? []).join(", "));
    const [fields, setFields] = useState(node.fields ?? []);
    const [methods, setMethods] = useState(node.methods ?? []);
    const [error, setError] = useState("");

    const id = name.trim();
    const draft: UmlNode = {
        ...node, id, kind,
        host: host || undefined,
        package: pkg.trim() || undefined,
        stereotype: stereotype.trim() || undefined,
        tags: readTags(tags).length ? readTags(tags) : undefined,
        constants: kind === "enum" ? constants.split(/[,\s]+/).filter(Boolean) : undefined,
        fields: fields.map(trimmed),
        methods: methods.map(trimmed),
    };

    // rows without a name yet are left out of the preview
    const named: UmlNode = {
        ...draft,
        fields: draft.fields!.filter((m) => m.name),
        methods: draft.methods!.filter((m) => m.name).map((m) => ({ ...m, params: m.params?.filter((p) => p.name) })),
    };
    const classes = [...new Set([...(id ? [id] : []), ...diagram.nodes.map((n) => n.id).filter((n) => n !== node.id)])];

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (id !== node.id && !isClassName(id)) return setError("The name can only use letters, numbers and _, and can't start with a number.");
        if (diagram.nodes.some((n) => n.id === id && n.id !== (isNew ? "" : node.id))) return setError(`There is already a class called ${id}.`);
        if (pkg.trim() !== (node.package ?? "") && pkg.trim() && !isPackage(pkg.trim())) return setError("A package looks like com.example.app.");

        const known = [...(node.fields ?? []), ...(node.methods ?? [])].flatMap((m) => [m.name, ...(m.params ?? []).map((p) => p.name)]);
        const problem = [...draft.fields!, ...draft.methods!].map((m) => problemWith(m, known)).find(Boolean);
        if (problem) return setError(problem);
        onSave(draft);
    };

    return (
        <Dialog title={isNew ? "New class" : `Edit ${node.id}`} size="medium" onClose={onClose}>
            <form onSubmit={save} className="grid gap-4">
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Name"><Input value={name} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} /></Field>
                    <Field label="Kind">
                        <Choice value={kind} onValueChange={selected=> {setKind(selected as Kind); setStereotype("");}}>
                            {KIND_TOOLS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
                        </Choice>
                    </Field>
                    <Field label="Custom stereotype"><Input value={stereotype} maxLength={100} placeholder="e.g. service" onChange={e => setStereotype(e.target.value)} /></Field>
                    <Field label="Package"><Input value={pkg} placeholder="com.example.app" onChange={(e) => setPkg(e.target.value)} /></Field>
                    <Field label="Tags"><Input value={tags} placeholder="core, needs review" onChange={(e) => setTags(e.target.value)} /></Field>
                    {diagram.hosts.length > 0 && (
                        <Field label="Host">
                            <Choice value={host} onValueChange={selected=> setHost(selected)}>
                                <option value="">None</option>
                                {diagram.hosts.map((h) => <option key={h.id}>{h.id}</option>)}
                            </Choice>
                        </Field>
                    )}
                </div>
                {kind === "enum" && (
                    <Field label="Constants" help="Separate them with commas."><Input value={constants} placeholder="ADMIN, MEMBER" onChange={(e) => setConstants(e.target.value)} /></Field>
                )}
                <MemberList word="Field" kind={kind} members={fields} classes={classes} onChange={setFields} />
                <MemberList word="Method" kind={kind} members={methods} classes={classes} onChange={setMethods} />
                <Preview within={saveNode(diagram, named, isNew ? undefined : node.id)} show={[id]} empty="Give the class a name." />
                <div className="sticky -bottom-5 -mx-5 -mb-5 flex items-center justify-end gap-2 border-t bg-background px-5 py-3">
                    <p role="alert" className="mr-auto text-sm text-destructive">{error}</p>
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit">{isNew ? "Add" : "Save"}</Button>
                </div>
            </form>
        </Dialog>
    );
}
