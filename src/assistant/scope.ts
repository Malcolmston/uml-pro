import { z } from "zod";
import { snapshotSchema } from "@/projects/contracts";
import type { Diagram } from "@/lib/uml";

// Older editor tabs may still request narrower access.
export const Snapshot = z
    .object({
        scope: z.enum(["none", "mentioned", "diagram"]),
        includeNotes: z.boolean(),
        includeSource: z.boolean(),
        diagram: snapshotSchema.shape.diagram.required(),
    })
    .strict();
export type Snapshot = z.infer<typeof Snapshot>;

export const mentionsIn = (text: string, names: string[]) =>
    names.filter((name) =>
        text
            .split(`@${name}`)
            .slice(1)
            .some((rest) => !/^[\p{L}\p{N}_$]/u.test(rest)),
    );

// The same projection runs before transport and at the tool boundary. Keep a local
// record of omitted data so an edit cannot implicitly remove or rename it.
export function projectDiagram(diagram: Diagram, includeNotes: boolean) {
    const hidden = diagram.nodes.filter((n) => n.hiddenFromAI);
    const names = new Set(hidden.map((n) => n.id));
    const referencesHidden = (value: unknown): boolean => {
        if (!names.size || !value) return false;
        if (typeof value === "string")
            return names.has(value) || !!value.match(/[\p{L}\p{N}_$]+/gu)?.some((w) => names.has(w));
        return typeof value === "object" && Object.values(value).some(referencesHidden);
    };
    const protectedParts: unknown[] = [...hidden];
    const nodes = diagram.nodes
        .filter((n) => !n.hiddenFromAI)
        .map((node) => {
            const { hiddenFromAI, ...visible } = node;
            for (const key of ["fields", "methods", "constants", "tags", "package", "stereotype"] as const) {
                if (referencesHidden(node[key])) {
                    protectedParts.push([node.id, key, node[key]]);
                    if (key === "fields" || key === "methods") {
                        visible[key] = node[key]?.filter((member) => !referencesHidden(member));
                    } else if (key === "constants" || key === "tags") {
                        visible[key] = node[key]?.filter((value) => !referencesHidden(value));
                    } else delete visible[key];
                }
            }
            return visible;
        });
    const ids = new Set(nodes.map((n) => n.id));
    const hosts = diagram.hosts.filter((h) => {
        if (nodes.some((n) => n.host === h.id)) return true;
        protectedParts.push(h);
        return false;
    });
    const links = diagram.links.filter((l) => {
        if (!l.hiddenFromAI && ids.has(l.from) && ids.has(l.to) && !referencesHidden(l.label)) return true;
        protectedParts.push(l);
        return false;
    });
    const notes = (diagram.notes ?? []).filter((n) => {
        if (includeNotes && !n.hiddenFromAI && (!n.on || ids.has(n.on)) && !referencesHidden(n.text)) return true;
        protectedParts.push(n);
        return false;
    });
    return { visible: { nodes, hosts, links, notes }, protectedParts };
}

export function restrictSnapshot(value: Snapshot, question: string): Snapshot {
    if (value.scope === "none")
        return {
            scope: "none",
            includeNotes: false,
            includeSource: false,
            diagram: { nodes: [], links: [], hosts: [], notes: [] },
        };
    const mentioned =
        value.scope === "mentioned"
            ? mentionsIn(
                  question,
                  value.diagram.nodes.map((n) => n.id),
              )
            : null;
    const nodes = value.diagram.nodes.map((n) =>
        mentioned && !mentioned.includes(n.id) ? { ...n, hiddenFromAI: true } : n,
    );
    const notes = value.diagram.notes.filter((n) => !mentioned || n.on);
    return { ...value, diagram: projectDiagram({ ...value.diagram, nodes, notes }, value.includeNotes).visible };
}
