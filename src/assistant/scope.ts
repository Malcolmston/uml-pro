import { z } from "zod";

const text = z.string().max(500);
const id = z.string().min(1).max(200);
const member = z.object({
    name: text, access: z.enum(["public","private","protected","package"]), type: text.optional(),
    mods: z.array(text).max(20).optional(),
    params: z.array(z.object({ name:text, type:text, mods:z.array(text).max(20).optional() })).max(50).optional(),
});
const language = z.enum(["java","kotlin","typescript","javascript","python","csharp","cpp","go","rust","swift","php","ruby"]);
const node = z.object({
    id, kind: z.enum(["class","abstract","interface","enum","record","annotation"]),
    level: z.number().int().min(0).max(1000), host: id.optional(), package: text.optional(),
    stereotype:text.optional(), tags:z.array(text).max(50).optional(), constants:z.array(text).max(100).optional(),
    fields:z.array(member).max(100).optional(), methods:z.array(member).max(100).optional(),
});
const link = z.object({ from:id,to:id,type:z.enum(["extends","implements","composition","aggregation","association","dependency"]),label:text.optional() });
const note = z.object({ id, kind:z.enum(["note","error"]), text:z.string().max(2000), on:id.optional() });
export const Scope = z.enum(["none","mentioned","diagram"]);
export type Scope = z.infer<typeof Scope>;
export const Snapshot = z.object({
    scope: Scope, includeNotes: z.boolean(), includeSource: z.boolean(),
    diagram: z.object({
        nodes: z.array(node).max(250), links:z.array(link).max(1000),
        hosts:z.array(z.object({ id,language,level:z.number().int().min(0).max(1000) })).max(100),
        notes:z.array(note).max(100),
    }),
}).strict();
export type Snapshot = z.infer<typeof Snapshot>;
const empty = { nodes:[], links:[], hosts:[], notes:[] };
export function restrictSnapshot(value: Snapshot, question: string): Snapshot {
    if (value.scope === "none") return { scope:"none", includeNotes:false, includeSource:false, diagram:empty };
    const mentioned = new Set(value.diagram.nodes.filter(n => question.split("@" + n.id).slice(1).some(rest => !/^[\p{L}\p{N}_$]/u.test(rest))).map(n=>n.id));
    const nodes = value.diagram.nodes.filter(n=>value.scope === "diagram" || mentioned.has(n.id));
    const ids = new Set(nodes.map(n=>n.id));
    const hosts = value.diagram.hosts.filter(h=>nodes.some(n=>n.host === h.id));
    const hostIds = new Set(hosts.map(h=>h.id));
    return {
        scope:value.scope, includeNotes:value.includeNotes, includeSource:value.includeSource,
        diagram:{
            nodes:nodes.map(n=>({...n,host:n.host && hostIds.has(n.host) ? n.host : undefined})),
            hosts, links:value.diagram.links.filter(l=>ids.has(l.from)&&ids.has(l.to)),
            notes:value.includeNotes ? value.diagram.notes.filter(n=>n.on ? ids.has(n.on) : value.scope==="diagram") : [],
        },
    };
}
