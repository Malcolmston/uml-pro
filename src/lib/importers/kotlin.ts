import type { Node } from "web-tree-sitter";
import { accessOf, all, baseName, found, javaType, kid, kids, member, modifiersOf as modifiers, modsOf, named, typeOfValue, words, type Importer } from "./syntax";

const TYPES = ["user_type", "nullable_type", "function_type", "parenthesized_type"];
const nameOf = (n?: Node) => (kid(n, "simple_identifier", "type_identifier")?.text ?? "").replaceAll("`", "");
const typeOf = (n: Node | undefined, fallback?: string) => javaType(kids(n, ...TYPES).pop(), fallback);

const property = (n: Node, holder: Node | undefined, isStatic: boolean) => {
    const mods = modifiers(n);
    const isFinal = kid(n, "binding_pattern_kind")?.text === "val";
    return member(nameOf(holder), accessOf(mods), [...(isStatic ? ["static" as const] : []), ...(isFinal ? ["final" as const] : [])], typeOf(holder, holder === n ? undefined : typeOfValue(named(n).pop())));
};

// without "val (a, b) = pair"
const properties = (body?: Node) => kids(body, "property_declaration").filter((p) => kid(p, "variable_declaration"));

export const kotlin: Importer = (root) => {
    const pkg = kid(kid(root, "package_header"), "identifier")?.text;

    return all(root, "class_declaration", "object_declaration").map((n) => {
        const mods = modifiers(n);
        const body = kid(n, "class_body", "enum_class_body");
        const has = (word: string) => mods.includes(word) || words(n, word).length > 0;
        const isInterface = has("interface");
        const companion = kid(kid(body, "companion_object"), "class_body");

        const method = (m: Node, isStatic: boolean) => {
            const list = modifiers(m);
            const params = kid(m, "function_value_parameters");
            // the type before the name is the one an extension function adds to
            const result = kids(m, ...TYPES).find((t) => t.startIndex > (params?.startIndex ?? 0));
            const hasBody = !!kid(m, "function_body");
            // "= x" leaves the type to be worked out
            const isValue = kid(m, "function_body")?.text.startsWith("=");
            return member(nameOf(m), accessOf(list), [
                ...(isStatic ? ["static" as const] : isInterface && hasBody ? ["default" as const] : []), ...modsOf(list).filter((x) => x !== "final"),
            ], javaType(result, isValue ? "Object" : "void"), kids(params, "parameter").map((p) => ({ name: nameOf(p), type: typeOf(p) })));
        };

        return found(nameOf(n), isInterface ? "interface" : has("enum") ? "enum" : has("annotation") ? "annotation" : has("data") ? "record" : has("abstract") || has("sealed") ? "abstract" : "class", {
            package: pkg,
            constants: kids(body, "enum_entry").map(nameOf),
            fields: [
                ...kids(kid(n, "primary_constructor"), "class_parameter").filter((p) => kid(p, "binding_pattern_kind")).map((p) => property(p, p, false)),
                ...properties(body).map((p) => property(p, kid(p, "variable_declaration"), false)),
                ...properties(companion).map((p) => property(p, kid(p, "variable_declaration"), true)),
            ],
            methods: [
                ...kids(body, "function_declaration").map((m) => method(m, false)),
                ...kids(companion, "function_declaration").map((m) => method(m, true)),
            ],
            // only a class is called with (...)
            parents: kids(n, "delegation_specifier").map((s) => ({
                name: baseName(s.text), type: kid(s, "constructor_invocation") ? "extends" as const : isInterface ? "extends" as const : "implements" as const,
            })),
        });
    });
};
