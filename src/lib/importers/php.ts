import type { Node } from "web-tree-sitter";
import { accessOf, all, extending, found, implementing, javaType, kid, kids, member, modsOf, named, nameOf, part, typeOfValue, words, written, type Importer } from "./syntax";

const KINDS = { class_declaration: "class", interface_declaration: "interface", enum_declaration: "enum", trait_declaration: "abstract" } as const;
const MODIFIERS = ["visibility_modifier", "static_modifier", "abstract_modifier", "readonly_modifier", "final_modifier"];
const variable = (n?: Node) => (n?.text ?? "").replace(/^\$/, "");

// PHP only says "array"; the comment above says what is in it
const docType = (doc: string, tag: string) => doc.match(new RegExp(`@${tag}(?!\\w)`))?.[1];
const typed = (type: Node | undefined, doc: string, name?: string, value?: Node) => {
    const text = written(type)?.replace(/\bfloat\b/g, "double").replace(/\bcallable\b/g, "Object");
    if (!/\b(array|iterable)\b/.test(text ?? "")) return javaType(text, typeOfValue(value));
    const line = name ? docType(doc, `(?:param\\s+(?=.*\\$${name}\\b)|var\\s+)(.+)`) : docType(doc, "return\\s+(.+)");
    // the type ends at the first space that isn't inside its brackets
    const inner = line?.replace(/\*\/.*$/, "").match(/^(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>|\{.*\}|[^\s<{]|\s*\|\s*)+/)?.[0]
        .replace(/array\{.*\}/g, "Map<string, mixed>").replace(/\barray<([^,<>]+)>/g, "Set<$1>").replace(/\b(array|iterable)</g, "Map<")
        .replace(/\b(array|iterable)\b/g, "List<Object>").replace(/\bfloat\b/g, "double");
    return inner ? javaType(inner) : text!.startsWith("?") ? "Optional<List<Object>>" : "List<Object>";
};
const docOf = (n: Node) => (n.previousNamedSibling?.type === "comment" ? n.previousNamedSibling.text : "");
// "namespace A;" covers what comes after it, and "namespace A {...}" what is inside
function packageOf(n: Node) {
    let at: Node | null = n;
    while (at && at.type !== "namespace_definition") at = at.previousNamedSibling ?? at.parent;
    return nameOf(at).replaceAll("\\", ".").toLowerCase() || undefined;
}

export const php: Importer = (root) =>
    all(root, ...Object.keys(KINDS)).map((n) => {
        const kind = KINDS[n.type as keyof typeof KINDS];
        const body = part(n, "body");
        const methods = kids(body, "method_declaration");
        const constructor = methods.find((m) => nameOf(m) === "__construct");
        const isReadOnly = words(n, "readonly_modifier").length > 0;
        const promoted = kids(part(constructor, "parameters"), "property_promotion_parameter");
        const fields = [
            ...kids(body, "property_declaration").flatMap((p) => kids(p, "property_element").map((e) => {
                const mods = [...words(p, ...MODIFIERS), ...(isReadOnly ? ["readonly"] : [])];
                return member(variable(named(e)[0]), accessOf(mods), modsOf(mods), typed(part(p, "type"), docOf(p), variable(named(e)[0]), named(named(e)[1])[0]));
            })),
            ...promoted.map((p) => {
                const mods = [...words(p, ...MODIFIERS), ...(isReadOnly ? ["readonly"] : [])];
                return member(variable(part(p, "name")), accessOf(mods), modsOf(mods), typed(part(p, "type"), docOf(constructor!), variable(part(p, "name"))));
            }),
            ...kids(body, "const_declaration").flatMap((c) => kids(c, "const_element").map((e) =>
                member(named(e)[0]?.text ?? "", accessOf(words(c, ...MODIFIERS)), ["static", "final"], typeOfValue(named(e)[1])))),
        ];
        const isAbstract = words(n, "abstract_modifier").length > 0;
        const isAttribute = /#\[\\?Attribute/.test(n.text.slice(0, 40));
        const readOnly = fields.length > 0 && fields.every((f) => f.mods?.includes("final") && !f.mods.includes("static"));
        const isRecord = kind === "class" && words(n, "final_modifier").length > 0 && readOnly;

        return found(nameOf(n), isAbstract ? "abstract" : isAttribute ? "annotation" : isRecord ? "record" : kind, {
            package: packageOf(n),
            constants: kids(body, "enum_case").map(nameOf),
            fields,
            methods: methods.filter((m) => !nameOf(m).startsWith("__")).map((m) => {
                const mods = words(m, ...MODIFIERS);
                const doc = docOf(m);
                return member(nameOf(m), accessOf(mods), modsOf(mods), typed(part(m, "return_type"), doc),
                    kids(part(m, "parameters"), "simple_parameter", "variadic_parameter").map((p) => ({ name: variable(part(p, "name")), type: typed(part(p, "type"), doc, variable(part(p, "name"))) })));
            }),
            parents: [
                ...extending(kids(n, "base_clause").flatMap((b) => named(b).map((x) => x.text))),
                ...implementing(kids(n, "class_interface_clause").flatMap((b) => named(b).map((x) => x.text))),
                ...extending(kids(body, "use_declaration").flatMap((u) => kids(u, "name", "qualified_name").map((x) => x.text))),
            ],
        });
    });
