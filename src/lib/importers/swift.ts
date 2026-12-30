import type { Node } from "web-tree-sitter";
import { accessOf, all, baseName, found, javaType, kid, kids, member, modifiersOf as modifiers, modsOf, part, parts, typeOfValue, words, written, type Importer } from "./syntax";

const plain = (name = "") => name.replaceAll("`", "");
const swiftType = (n?: Node, fallback?: string) => javaType(written(n)?.replace(/\b(any|some|inout)\s+/g, "").replace(/!$/, "").replace(/:(?=\S)/g, ": ").replace(/\b[\w.]+\.(Type|Protocol)\b/g, "Object"), fallback);
const nameOf = (n: Node) => plain(parts(n, "name")[0]?.text);
const RAW = ["String", "Int", "Codable", "CaseIterable", "Equatable", "Hashable", "Sendable", "Identifiable", "Error"];

const method = (m: Node, inProtocol: boolean) => {
    const mods = modifiers(m);
    // the grammar calls both the name and the type "name", so the type is the last one
    const result = parts(m, "name")[1];
    const params = kids(m, "parameter").map((p) => ({ name: plain(parts(p, "name")[0]?.text), type: swiftType(parts(p, "name")[1] ?? kids(p, "array_type", "optional_type", "dictionary_type").pop()) }));
    return member(nameOf(m), accessOf(mods, inProtocol ? "public" : "package"), modsOf(mods.filter((w) => w !== "final").map((w) => (w === "class" ? "static" : w))), swiftType(result, "void"), params);
};
// "let a: Int, b = 2" declares several
const properties = (p: Node, inProtocol: boolean) => {
    const patterns = parts(p, "name");
    const mods = modifiers(p);
    const isFinal = !inProtocol && /\blet\b/.test(p.text.slice(0, (patterns[0]?.startIndex ?? p.startIndex) - p.startIndex));
    return patterns.map((pattern, i) => {
        const isOwn = (n: Node) => n.startIndex > pattern.startIndex && n.startIndex < (patterns[i + 1]?.startIndex ?? p.endIndex);
        return member(plain((part(pattern, "bound_identifier") ?? pattern).text), accessOf(mods, inProtocol ? "public" : "package"),
            [...modsOf(mods), ...(isFinal ? ["final" as const] : [])], swiftType(kids(p, "type_annotation").find(isOwn), typeOfValue(parts(p, "value").find(isOwn))));
    }).filter((f) => /^\w+$/.test(f.name));
};

export const swift: Importer = (root) =>
    all(root, "class_declaration", "protocol_declaration").map((n) => {
        const inProtocol = n.type === "protocol_declaration";
        const body = part(n, "body");
        const kind = inProtocol ? "interface" : words(n, "enum").length ? "enum" : words(n, "struct").length ? "record" : "class";
        const parents = kids(n, "inheritance_specifier").map((i) => baseName(i.text)).filter((p) => !RAW.includes(p));
        return found(baseName(nameOf(n)), kind, {
            part: words(n, "extension").length ? "extra" : undefined,
            constants: kids(body, "enum_entry").flatMap((e) => parts(e, "name").map((x) => plain(x.text))),
            fields: kids(body, "property_declaration", "protocol_property_declaration").flatMap((p) => properties(p, inProtocol)),
            methods: kids(body, "function_declaration", "protocol_function_declaration").map((m) => method(m, inProtocol)).filter((m) => /^\w+$/.test(m.name)),
            parents: parents.map((name) => ({ name, type: inProtocol ? "extends" as const : undefined })),
        });
    });
