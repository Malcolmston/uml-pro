import type { Node } from "web-tree-sitter";
import { all, baseName, found, javaType, kid, kids, member, named, nameOf, part, parts, written, type Importer } from "./syntax";

const plain = (name: string) => name.replace(/^r#/, "");
const access = (n: Node) => {
    const word = kid(n, "visibility_modifier")?.text;
    return word === "pub" ? "public" as const : word ? "package" as const : "private" as const;
};
const method = (n: Node, self: string, inTrait: boolean) => {
    const params = part(n, "parameters");
    const type = (n?: Node, fallback?: string) => javaType(written(n)?.replace(/\bSelf\b/g, self), fallback);
    const isSelf = (p: Node) => p.type === "self_parameter" || part(p, "pattern")?.type === "self";
    const mods = !named(params).some(isSelf) ? ["static" as const] : inTrait && part(n, "body") ? ["default" as const] : [];
    return member(plain(nameOf(n)), inTrait ? "public" : access(n), mods, type(part(n, "return_type"), "void"),
        kids(params, "parameter").filter((p) => !isSelf(p)).map((p, i) => ({
            name: plain(/^(?:&|mut\s|ref\s)*((?:r#)?\w+)$/.exec(part(p, "pattern")?.text ?? "")?.[1] ?? `arg${i + 1}`), type: type(part(p, "type")),
        })));
};

const constants = (body?: Node) => kids(body, "const_item").map((c) => member(plain(nameOf(c)), access(c), ["static", "final"], javaType(part(c, "type"))));
// "struct Meters(pub f64)" has a type but no name for what it holds
const unnamed = (body?: Node) => {
    const types = body?.type === "ordered_field_declaration_list" ? parts(body, "type") : [];
    return types.map((t, i) => member(types.length > 1 ? `value${i + 1}` : "value", t.previousNamedSibling?.type === "visibility_modifier" ? "public" : "private", [], javaType(t)));
};

export const rust: Importer = (root) => [
    ...all(root, "struct_item", "union_item").map((n) => {
        const fields = kids(part(n, "body"), "field_declaration");
        // how the generator here writes "extends"
        const base = fields.find((f) => nameOf(f) === "base" && root.text.includes(`base: ${part(f, "type")?.text}::new(`));
        return found(nameOf(n), "class", {
            fields: [...fields.filter((f) => f !== base).map((f) => member(plain(nameOf(f)), access(f), [], javaType(part(f, "type")))), ...unnamed(part(n, "body"))],
            parents: base ? [{ name: baseName(part(base, "type")?.text ?? ""), type: "extends" as const }] : [],
        });
    }),
    ...all(root, "trait_item").map((n) => found(nameOf(n), "interface", {
        fields: constants(part(n, "body")).map((f) => ({ ...f, access: "public" as const })),
        methods: kids(part(n, "body"), "function_signature_item", "function_item").map((m) => method(m, nameOf(n), true)),
        parents: named(part(n, "bounds")).map((b) => ({ name: baseName(b.text), type: "extends" as const })),
    })),
    ...all(root, "enum_item").map((n) => found(nameOf(n), "enum", { constants: kids(part(n, "body"), "enum_variant").map(nameOf) })),
    ...all(root, "impl_item").map((n) => {
        const id = baseName(part(n, "type")?.text ?? "");
        const trait = part(n, "trait");
        const body = part(n, "body");
        return found(id, "class", {
            part: "extra",
            fields: constants(body),
            methods: kids(body, "function_item").filter((m) => nameOf(m) !== "new").map((m) => ({ ...method(m, id, false), ...(trait ? { access: "public" as const } : {}) })),
            parents: trait ? [{ name: baseName(trait.text), type: "implements" as const }] : [],
        });
    }),
];
