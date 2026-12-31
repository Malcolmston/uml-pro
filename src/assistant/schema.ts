import { z } from "zod";

// Legacy internal diagram operation types. Not exposed to the assistant.

const mods = z.array(z.string()).optional().describe('such as "static", "final" or "abstract"');
const param = z.object({ name: z.string(), type: z.string(), mods });
const field = z.object({ access: z.enum(["public", "private", "protected", "package"]), name: z.string(), type: z.string(), mods });
const method = field.extend({ type: z.string().describe("what it returns, or void"), params: z.array(param) });
const kind = z.enum(["class", "abstract", "interface", "enum", "record", "annotation"]);
const relation = z.enum(["extends", "implements", "composition", "aggregation", "association", "dependency"]);
const language = z.enum(["java", "kotlin", "typescript", "javascript", "python", "csharp", "cpp", "go", "rust", "swift", "php", "ruby"]);
const about = {
    package: z.string().optional(),
    host: z.string().optional().describe("the name of a host that is in the diagram"),
    tags: z.array(z.string()).optional(),
    constants: z.array(z.string()).optional().describe("only for an enum"),
    fields: z.array(field).optional(),
    methods: z.array(method).optional(),
};

const change = z.discriminatedUnion("action", [
    z.object({ action: z.literal("addClass"), name: z.string(), kind, ...about }),
    z.object({ action: z.literal("editClass"), name: z.string(), newName: z.string().optional(), kind: kind.optional(), ...about }),
    z.object({ action: z.literal("deleteClass"), name: z.string() }),
    z.object({ action: z.literal("moveClass"), name: z.string(), x: z.number(), y: z.number() }),
    z.object({ action: z.literal("addLink"), from: z.string(), to: z.string(), type: relation, label: z.string().optional() }),
    z.object({ action: z.literal("deleteLink"), from: z.string(), to: z.string(), type: relation }),
    z.object({ action: z.literal("addNote"), kind: z.enum(["note", "error"]), text: z.string(), on: z.string().optional().describe("the class it is about") }),
    z.object({ action: z.literal("editNote"), id: z.string(), text: z.string() }),
    z.object({ action: z.literal("deleteNote"), id: z.string() }),
    z.object({ action: z.literal("addHost"), name: z.string(), language, classes: z.array(z.string()).min(1) }),
]);
export type Change = z.infer<typeof change>;

