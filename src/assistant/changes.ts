import { addLink, nextHostLevel, nextNoteId, removeLink, removeNodes, removeNote, saveHost, saveNode, saveNote } from "@/lib/edit";
import { carryOffsets, layout } from "@/lib/layout";
import { isClassName, isPackage, memberText, problemWith, trimmed } from "@/lib/members";
import type { Saved } from "@/lib/saved";
import type { Diagram, UmlNode } from "@/lib/uml";
import type { Change } from "./schema";

export type Line = { sign: "+" | "-"; text: string };
// one change in words; it was not made when there is an error
export type Step = { tone: "add" | "edit" | "delete"; title: string; lines: Line[]; error?: string };

type Result = Omit<Step, "error"> & { diagram: Diagram; offsets?: Saved["offsets"]; renamed?: { from: string; to: string } };

const find = (diagram: Diagram, name: string): UmlNode => {
    const node = diagram.nodes.find((n) => n.id === name);
    if (!node) throw new Error(`There is no class called ${name}.`);
    return node;
};

// everything a class says, one line each, to compare it before and after
const factsOf = (n: UmlNode, diagram: Diagram): string[] => [
    `kind: ${n.kind}`,
    ...(n.stereotype ? [`stereotype: ${n.stereotype}`] : []),
    ...(n.package ? [`package: ${n.package}`] : []),
    ...(n.host ? [`host: ${n.host}`] : []),
    ...(n.tags ?? []).map((t) => `tag: ${t}`),
    ...(n.constants ?? []),
    ...[...(n.fields ?? []), ...(n.methods ?? [])].map(memberText),
    ...diagram.links.filter((l) => l.from === n.id || l.to === n.id).map((l) => `link: ${l.from} ${l.type} ${l.to}`),
];

function compare(before: string[], after: string[]): Line[] {
    return [
        ...before.filter((t) => !after.includes(t)).map((text): Line => ({ sign: "-", text })),
        ...after.filter((t) => !before.includes(t)).map((text): Line => ({ sign: "+", text })),
    ];
}

function edited(diagram: Diagram, old: UmlNode, c: Extract<Change, { action: "addClass" | "editClass" }>, id: string): UmlNode {
    if (id !== old.id || c.action === "addClass") {
        if (!isClassName(id) || Object.hasOwn(Object.prototype, id)) throw new Error(`"${id}" can't be the name of a class.`);
        if (diagram.nodes.some((n) => n.id === id)) throw new Error(`There is already a class called ${id}.`);
    }
    if (c.package && !isPackage(c.package)) throw new Error(`"${c.package}" can't be the name of a package.`);
    if (c.host && !diagram.hosts.some((h) => h.id === c.host)) throw new Error(`There is no host called ${c.host}.`);

    const kind = c.kind ?? old.kind;
    const fields = c.fields?.map(trimmed) ?? old.fields;
    const methods = c.methods?.map(trimmed) ?? old.methods;
    const known = [...(old.fields ?? []), ...(old.methods ?? [])].flatMap((m) => [m.name, ...(m.params ?? []).map((p) => p.name)]);
    const problem = [...(fields ?? []), ...(methods ?? [])].map((m) => problemWith(m, known)).find(Boolean);
    if (problem) throw new Error(problem);
    return {
        ...old, id, kind, fields, methods,
        stereotype: c.stereotype === undefined ? (kind === old.kind ? old.stereotype : undefined) : c.stereotype.trim() || undefined,
        package: (c.package ?? old.package) || undefined,
        host: (c.host ?? old.host) || undefined,
        tags: c.tags ? (c.tags.length ? [...new Set(c.tags)] : undefined) : old.tags,
        constants: kind === "enum" ? c.constants ?? old.constants : undefined,
    };
}

function run({ diagram, offsets }: Saved, c: Change): Result {
    switch (c.action) {
        case "addClass": {
            const next = saveNode(diagram, edited(diagram, { id: c.name, kind: c.kind, level: 0 }, c, c.name));
            return { tone: "add", title: `Add ${c.name}`, lines: compare([], factsOf(find(next, c.name), next)), diagram: next };
        }
        case "editClass": {
            const old = find(diagram, c.name);
            const id = c.newName ?? old.id;
            const next = saveNode(diagram, edited(diagram, old, c, id), old.id);
            // the new name is in the title, so what it does to other lines isn't repeated
            const renamedOnly = saveNode(diagram, { ...old, id }, old.id);
            const title = id === old.id ? `Change ${id}` : `Rename ${old.id} to ${id}`;
            return { tone: "edit", title, lines: compare(factsOf(find(renamedOnly, id), renamedOnly), factsOf(find(next, id), next)), diagram: next, renamed: { from: old.id, to: id } };
        }
        case "deleteClass": {
            const lost = [...factsOf(find(diagram, c.name), diagram), ...(diagram.notes ?? []).filter((n) => n.on === c.name).map((n) => `${n.kind}: ${n.text}`)];
            return { tone: "delete", title: `Delete ${c.name}`, lines: compare(lost, []), diagram: removeNodes(diagram, [c.name]) };
        }
        case "moveClass": {
            find(diagram, c.name);
            const box = layout(diagram, {}, offsets, 0).boxes.find((b) => b.node.id === c.name)!;
            const old = offsets[c.name] ?? { x: 0, y: 0 };
            const moved = { x: old.x + Math.max(box.min.x, c.x) - box.x, y: old.y + Math.max(box.min.y, c.y) - box.y };
            return { tone: "edit", title: `Move ${c.name} to (${c.x}, ${c.y})`, lines: [], diagram, offsets: { ...offsets, [c.name]: moved } };
        }
        case "addLink": {
            find(diagram, c.from);
            find(diagram, c.to);
            const next = addLink(diagram, { from: c.from, to: c.to, type: c.type, ...(c.label && { label: c.label }) });
            if (next === diagram) throw new Error(c.from === c.to ? "A class can't be linked to itself." : "They are already linked that way.");
            return { tone: "add", title: `Link ${c.from} to ${c.to}`, lines: [{ sign: "+", text: `${c.type}${c.label ? `: ${c.label}` : ""}` }], diagram: next };
        }
        case "deleteLink": {
            const next = removeLink(diagram, c);
            if (next.links.length === diagram.links.length) throw new Error("There is no such link.");
            return { tone: "delete", title: `Unlink ${c.from} from ${c.to}`, lines: [{ sign: "-", text: c.type }], diagram: next };
        }
        case "addNote": {
            if (c.on) find(diagram, c.on);
            if (!c.text.trim()) throw new Error("The note is empty.");
            const next = saveNote(diagram, { id: nextNoteId(diagram), kind: c.kind, text: c.text.trim(), ...(c.on && { on: c.on }) });
            return { tone: "add", title: `Add ${c.kind === "error" ? "an error" : "a note"}${c.on ? ` on ${c.on}` : ""}`, lines: [{ sign: "+", text: c.text }], diagram: next };
        }
        case "editNote": case "deleteNote": {
            const note = diagram.notes?.find((n) => n.id === c.id);
            if (!note) throw new Error("There is no such note.");
            const what = `${note.kind === "error" ? "error" : "note"}${note.on ? ` on ${note.on}` : ""}`;
            if (c.action === "deleteNote") return { tone: "delete", title: `Delete the ${what}`, lines: compare([note.text], []), diagram: removeNote(diagram, c.id) };
            if (!c.text.trim()) throw new Error("The note is empty.");
            return { tone: "edit", title: `Change the ${what}`, lines: compare([note.text], [c.text]), diagram: saveNote(diagram, { ...note, text: c.text.trim() }) };
        }
        case "addHost": {
            if (!c.name.trim() || diagram.hosts.some((h) => h.id === c.name)) throw new Error(`"${c.name}" can't be the name of a new host.`);
            c.classes.forEach((name) => find(diagram, name));
            const next = saveHost(diagram, { id: c.name, language: c.language, level: nextHostLevel(diagram) }, c.classes);
            return { tone: "add", title: `Add the host ${c.name}`, lines: [c.language, ...c.classes].map((text) => ({ sign: "+", text })), diagram: next };
        }
    }
}

const NAMES: Record<Change["action"], string> = {
    addClass: "Add", editClass: "Change", deleteClass: "Delete", moveClass: "Move", addLink: "Link", deleteLink: "Unlink",
    addNote: "Add a note", editNote: "Change a note", deleteNote: "Delete a note", addHost: "Add the host",
};
const subject = (c: Change) => ("from" in c ? `${c.from} to ${c.to}` : "name" in c ? c.name : "");

// makes the changes one after another on a copy, and says what each one did
export function applyChanges(saved: Saved, changes: Change[]): { saved: Saved; steps: Step[] } {
    const steps = changes.map((c): Step => {
        try {
            const { diagram, offsets, renamed, ...step } = run(saved, c);
            saved = { diagram, offsets: offsets ?? carryOffsets(saved.diagram, diagram, saved.offsets, renamed) };
            return step;
        } catch (error) {
            return { tone: "edit", title: `${NAMES[c.action]} ${subject(c)}`.trim(), lines: [], error: (error as Error).message };
        }
    });
    return { saved, steps };
}
