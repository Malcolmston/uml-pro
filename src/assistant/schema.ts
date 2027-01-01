import { z } from "zod";

// Only these operations can be proposed, and the editor validates again before applying.

const text = z.string().max(1000);
const id = z.string().min(1).max(256);
const mods = z.array(z.string().max(80)).max(32).optional().describe('such as "static", "final" or "abstract"');
const param = z.object({ name: text, type: text, mods });
const field = z.object({ access: z.enum(["public", "private", "protected", "package"]), name: text, type: text, mods });
const method = field.extend({ type: text.describe("what it returns, or void"), params: z.array(param) });
const kind = z.enum(["class", "abstract", "interface", "enum", "record", "annotation"]);
const relation = z.enum(["extends", "implements", "composition", "aggregation", "association", "dependency"]);
const language = z.enum([
    "java",
    "kotlin",
    "typescript",
    "javascript",
    "python",
    "csharp",
    "cpp",
    "go",
    "rust",
    "swift",
    "php",
    "ruby",
]);
const about = {
    stereotype: z.string().max(100).optional().describe("Custom UML element label, e.g. service or queue"),
    package: text.optional(),
    host: text.optional().describe("the name of a host that is in the diagram"),
    tags: z.array(text).optional(),
    constants: z.array(text).optional().describe("only for an enum"),
    fields: z.array(field).optional(),
    methods: z.array(method).optional(),
};

const change = z.discriminatedUnion("action", [
    z.object({ action: z.literal("addClass"), name: id, kind, ...about }),
    z.object({ action: z.literal("editClass"), name: id, newName: id.optional(), kind: kind.optional(), ...about }),
    z.object({ action: z.literal("deleteClass"), name: id }),
    z.object({
        action: z.literal("moveClass"),
        name: id,
        x: z.number().min(0).max(1000000),
        y: z.number().min(0).max(1000000),
    }),
    z.object({ action: z.literal("addLink"), from: id, to: id, type: relation, label: text.optional() }),
    z.object({ action: z.literal("deleteLink"), from: id, to: id, type: relation }),
    z.object({
        action: z.literal("addNote"),
        kind: z.enum(["note", "error"]),
        text,
        on: id.optional().describe("the class it is about"),
    }),
    z.object({ action: z.literal("editNote"), id, text }),
    z.object({ action: z.literal("deleteNote"), id }),
    z.object({ action: z.literal("addHost"), name: id, language, classes: z.array(id).min(1) }),
]);
// Several provider calls may be needed, but the editor receives one atomic proposal.
export const proposal = z.object({ changes: z.array(change).min(1).max(3000) }).strict();
export const batch = proposal.extend({
    more: z.boolean().optional().describe("True only if more diagram changes are needed in another batch"),
});
export const clarification = z
    .object({
        question: z.string().trim().min(1).max(600),
        choices: z.array(z.string().trim().min(1).max(160)).max(5).optional(),
    })
    .strict();
export type Change = z.infer<typeof change>;
