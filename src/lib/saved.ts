import { addLink, dropEmptyHosts } from "./edit";
import { languageById } from "./languages";
import { STEREOTYPE, type Offsets } from "./layout";
import { ACCESS, isModifier } from "./members";
import { NOTE_STYLE } from "./notes";
import { RELATION_TOOLS } from "./tools";
import type { Diagram, Member, UmlHost, UmlLink, UmlNode, UmlNote } from "./uml";

export type Saved = { diagram: Diagram; offsets: Offsets };

const isText = (value: unknown): value is string => typeof value === "string";
const optional = (value: unknown) => (isText(value) ? value : undefined);
const objects = (value: unknown): any[] => (Array.isArray(value) ? value.filter((v) => v && typeof v === "object") : []);
const byId = (list: any[]) => [...new Map(list.filter((v) => v.id && isText(v.id)).map((v) => [v.id, v])).values()];
const level = (value: unknown) => (Number.isFinite(value) ? (value as number) : 0);

const modifiers = (value: unknown) => (Array.isArray(value) && value.some(isModifier) ? [...new Set(value.filter(isModifier))] : undefined);

const members = (value: unknown, isMethod: boolean): Member[] =>
    objects(value).filter((m) => isText(m.name) && Object.hasOwn(ACCESS, m.access)).map((m) => ({
        ...m,
        type: optional(m.type),
        mods: modifiers(m.mods),
        params: isMethod ? objects(m.params).filter((p) => isText(p.name) && isText(p.type)).map((p) => ({ name: p.name, type: p.type, mods: modifiers(p.mods) })) : undefined,
    }));

// keeps what can be drawn from a saved diagram and leaves out anything broken
function clean(saved: any): Saved | null {
    if (!Array.isArray(saved?.diagram?.nodes)) return null;
    const hosts: UmlHost[] = byId(objects(saved.diagram.hosts)).filter((h) => languageById(h.language)).map((h) => ({ ...h, level: level(h.level) }));
    const nodes: UmlNode[] = byId(objects(saved.diagram.nodes)).filter((n) => Object.hasOwn(STEREOTYPE, n.kind)).map((n) => ({
        ...n,
        level: level(n.level),
        host: hosts.some((h) => h.id === n.host) ? n.host : undefined,
        package: optional(n.package),
        stereotype: optional(n.stereotype),
        tags: Array.isArray(n.tags) ? [...new Set<string>(n.tags.filter(isText))] : undefined,
        constants: Array.isArray(n.constants) ? n.constants.filter(isText) : undefined,
        fields: members(n.fields, false),
        methods: members(n.methods, true),
    }));
    const links: UmlLink[] = objects(saved.diagram.links)
        .filter((l) => RELATION_TOOLS.some((t) => t.type === l.type))
        .map((l) => ({ ...l, label: optional(l.label) }));
    const notes: UmlNote[] = byId(objects(saved.diagram.notes))
        .filter((n) => isText(n.text) && Object.hasOwn(NOTE_STYLE, n.kind))
        .map((n) => ({ ...n, on: nodes.some((node) => node.id === n.on) ? n.on : undefined }));
    const offsets = Object.entries<any>(saved.offsets ?? {}).filter(([, p]) => Number.isFinite(p?.x) && Number.isFinite(p?.y));
    return {
        diagram: dropEmptyHosts(links.reduce(addLink, { hosts, nodes, links: [], notes })),
        offsets: Object.fromEntries(offsets),
    };
}

export function load(key: string): Saved | null {
    try {
        return clean(JSON.parse(localStorage.getItem(key) ?? "null"));
    } catch {
        return null; // nothing saved, or storage is turned off
    }
}
