import type { Diagram, Member, UmlHost, UmlLink, UmlNode, UmlNote } from "./uml";

const PER_ROW = 5;

// the changes the tools can make; each returns a new diagram

export function saveNode(diagram: Diagram, node: UmlNode, oldId?: string): Diagram {
    if (!oldId) {
        // a new class joins the last row around it, or starts another when that row is full
        const levels = diagram.nodes.filter((n) => n.host === node.host && n.package === node.package).map((n) => n.level);
        const last = Math.max(0, ...levels);
        const level = levels.filter((l) => l === last).length < PER_ROW ? last : last + 1;
        return { ...diagram, nodes: [...diagram.nodes, { ...node, level }] };
    }

    // a new name has to reach everything that mentions the old one
    const rename = (text: string) => (oldId === node.id ? text : text.replace(/[\p{L}\p{N}_$]+/gu, (word) => (word === oldId ? node.id : word)));
    const fix = (m: Member): Member => ({ ...m, type: m.type && rename(m.type), params: m.params?.map((p) => ({ ...p, type: rename(p.type) })) });
    return {
        ...diagram,
        nodes: diagram.nodes.map((n) => {
            const next = n.id === oldId ? node : n;
            return { ...next, fields: next.fields?.map(fix), methods: next.methods?.map(fix) };
        }),
        links: diagram.links.map((l) => ({ ...l, from: l.from === oldId ? node.id : l.from, to: l.to === oldId ? node.id : l.to })),
        notes: diagram.notes?.map((n) => (n.on === oldId ? { ...n, on: node.id } : n)),
    };
}

export const removeNodes = (diagram: Diagram, ids: string[]): Diagram => ({
    ...diagram,
    nodes: diagram.nodes.filter((n) => !ids.includes(n.id)),
    links: diagram.links.filter((l) => !ids.includes(l.from) && !ids.includes(l.to)),
    notes: diagram.notes?.filter((n) => !n.on || !ids.includes(n.on)),
});

export function saveNote(diagram: Diagram, note: UmlNote): Diagram {
    const notes = diagram.notes ?? [];
    return { ...diagram, notes: notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note] };
}
export const removeNote = (diagram: Diagram, id: string): Diagram => ({ ...diagram, notes: diagram.notes?.filter((n) => n.id !== id) });
export const nextNoteId = (diagram: Diagram) => `${Math.max(0, ...(diagram.notes ?? []).map((n) => Number(n.id) || 0)) + 1}`;

const same = (a: UmlLink, b: UmlLink) => a.from === b.from && a.to === b.to && a.type === b.type;
export function addLink(diagram: Diagram, link: UmlLink): Diagram {
    const exists = (id: string) => diagram.nodes.some((n) => n.id === id);
    if (link.from === link.to || !exists(link.from) || !exists(link.to) || diagram.links.some((l) => same(l, link))) return diagram;
    return { ...diagram, links: [...diagram.links, link] };
}
export const removeLink = (diagram: Diagram, link: UmlLink): Diagram => ({ ...diagram, links: diagram.links.filter((l) => !same(l, link)) });

export function swapLink(diagram: Diagram, link: UmlLink): Diagram {
    const swapped = { ...link, from: link.to, to: link.from };
    return { ...diagram, links: diagram.links.filter((l) => !same(l, swapped)).map((l) => (same(l, link) ? swapped : l)) };
}

// a host is only drawn around its classes, so an empty one would be out of reach
export const dropEmptyHosts = (diagram: Diagram): Diagram =>
    ({ ...diagram, hosts: diagram.hosts.filter((h) => diagram.nodes.some((n) => n.host === h.id)) });

export const nextHostLevel = (diagram: Diagram) => Math.max(-1, ...diagram.hosts.map((h) => h.level)) + 1;

// puts exactly the chosen classes in a host
export function saveHost(diagram: Diagram, host: UmlHost, ids: string[], oldId?: string): Diagram {
    return {
        ...diagram,
        hosts: oldId ? diagram.hosts.map((h) => (h.id === oldId ? host : h)) : [...diagram.hosts, host],
        nodes: diagram.nodes.map((n) =>
            ids.includes(n.id) ? { ...n, host: host.id } : n.host === oldId && oldId ? { ...n, host: undefined } : n),
    };
}

// puts exactly the chosen classes in a package; "old" is the package being edited
export function savePackage(diagram: Diagram, name: string, ids: string[], old?: { name: string; host?: string }): Diagram {
    return {
        ...diagram,
        nodes: diagram.nodes.map((n) =>
            ids.includes(n.id) ? { ...n, package: name }
            : old && n.package === old.name && n.host === old.host ? { ...n, package: undefined }
            : n),
    };
}

// puts a tag on exactly the chosen classes; "old" is the tag being edited
export function saveTag(diagram: Diagram, tag: string, ids: string[], old?: string): Diagram {
    return {
        ...diagram,
        nodes: diagram.nodes.map((n) => {
            const rest = (n.tags ?? []).filter((t) => t !== old);
            const tags = ids.includes(n.id) ? [...new Set([...rest, tag])] : rest;
            return { ...n, tags: tags.length ? tags : undefined };
        }),
    };
}
