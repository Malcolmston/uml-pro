import type { Node } from "web-tree-sitter";
import { parseType, typeText } from "../types";
import type { Access, Kind, Member, Modifier, Param } from "../uml";

// one class found in source code, before it is matched up with the rest of the diagram
export type Found = {
    id: string;
    kind: Kind;
    package?: string;
    constants: string[];
    fields: Member[];
    methods: Member[];
    // "type" is left out when the language doesn't say if a parent is a class or an interface
    parents: { name: string; type?: "extends" | "implements" }[];
    // one of several places that make up a class: "partial" can stand alone, "extra" only adds to a class found elsewhere
    part?: "partial" | "extra";
};
export type Importer = (root: Node) => Found[];

export const named = (n: Node | null | undefined): Node[] => (n?.namedChildren ?? []).filter((c): c is Node => !!c);
export const all = (n: Node, ...types: string[]) => n.descendantsOfType(types).filter((c): c is Node => !!c);
export const kids = (n: Node | null | undefined, ...types: string[]) => named(n).filter((c) => types.includes(c.type));
export const kid = (n: Node | null | undefined, ...types: string[]) => kids(n, ...types)[0];
export const part = (n: Node | null | undefined, field: string) => n?.childForFieldName(field) ?? undefined;
export const parts = (n: Node, field: string) => n.childrenForFieldName(field).filter((c): c is Node => !!c);
export const nameOf = (n: Node | null | undefined) => part(n, "name")?.text ?? "";
// keywords such as "static" that sit in front of a member's name
export const words = (n: Node | null | undefined, ...types: string[]) =>
    (n?.children ?? []).filter((c) => c && types.includes(c.type)).flatMap((c) => c!.text.split(/\s+/));

// the keywords in front of a declaration, without its annotations
export const modifiersOf = (n: Node | null | undefined) =>
    (kid(n, "modifiers")?.children ?? []).filter((c) => c && !/annotation|attribute|comment/.test(c.type)).flatMap((c) => c!.text.split(/\s+/));
// true when nothing of the given types sits between a node and the one it is in
export function directlyIn(n: Node, outer: Node, ...types: string[]) {
    let at = n.parent;
    while (at && at.id !== outer.id && !types.includes(at.type)) at = at.parent;
    return at?.id === outer.id;
}

// types that a diagram has no way to show
const UNKNOWN = [
    "function_type", "constructor_type", "function_pointer_type", "object_type", "struct_type", "interface_type", "channel_type",
    "index_type_query", "type_query", "lookup_type", "conditional_type", "placeholder_type_specifier", "decltype", "metatype",
];
const IGNORED = /comment$|^(annotation|marker_annotation|type_modifiers|type_projection_modifiers|variance_modifier|lifetime)$/;

// the text of a type, cut down to what parseType understands
export function written(n: Node | null | undefined): string | undefined {
    if (!n) return undefined;
    const inner = named(n).filter((c) => !IGNORED.test(c.type));
    const isLiteral = (...types: string[]) => types.includes(inner[0]?.type ?? "");
    if (UNKNOWN.includes(n.type)) return "Object";
    switch (n.type) {
        case "literal_type": return isLiteral("string") ? "string" : isLiteral("number", "unary_expression") ? "number" : isLiteral("true", "false") ? "boolean" : n.text;
        case "template_literal_type": return "string";
        case "type_predicate": return "boolean";
        case "asserts": case "unit_type": case "empty_type": return "void";
        case "tuple_type": return inner.length > 1 ? "Object" : inner.length ? written(named(inner[0]).pop() ?? inner[0]) : "void";
        case "intersection_type": case "bounded_type": case "protocol_composition_type": case "dependent_type": return written(inner[0]);
        case "wildcard": return written(inner.pop()) ?? "Object";
        case "type_binding": return written(part(n, "type"));
        case "union_type": return [...new Set(inner.map((c) => (c.text === "false" ? "null" : written(c))))].join(" | ");
        case "sized_type_specifier": return /char|short|long/.exec(n.text)?.[0].replace("char", "int8_t") ?? "int";
        case "struct_specifier": case "class_specifier": case "union_specifier": case "enum_specifier": return nameOf(n) || "Object";
        case "array_type": if (part(n, "length")) return `[]${written(part(n, "element"))}`; break;
        case "scoped_type_identifier": if (part(n, "path")) return nameOf(n); break;
        case "template_type":
            if (nameOf(n) === "function") return "Object";
            if (nameOf(n) === "array") return `vector<${written(named(part(n, "arguments"))[0])}>`;
    }
    let text = "", at = n.startIndex;
    for (const c of n.children) {
        if (!c) continue;
        text += n.text.slice(at - n.startIndex, c.startIndex - n.startIndex) + (IGNORED.test(c.type) ? "" : c.isNamed ? written(c) : c.text);
        at = c.endIndex;
    }
    return (text + n.text.slice(at - n.startIndex)).replace(/<[\s,]+/g, "<");
}

export const javaType = (source?: string | Node, fallback = "Object") => {
    const text = typeof source === "string" ? source : written(source);
    return text?.trim() ? typeText(parseType(text.replace(/^\s*(:|->)\s*/, ""))) || fallback : fallback;
};

const LITERALS: Record<string, string> = {
    integer: "int", integer_literal: "int", number_literal: "int", long_literal: "long", number: "double", float: "double", real_literal: "double",
    string: "String", template_string: "String", string_literal: "String", line_string_literal: "String", encapsed_string: "String",
    true: "boolean", false: "boolean", boolean: "boolean", boolean_literal: "boolean",
    array: "List<Object>", list: "List<Object>", list_comprehension: "List<Object>", array_literal: "List<Object>", array_creation_expression: "List<Object>",
    dictionary: "Map<Object, Object>", dictionary_literal: "Map<Object, Object>",
};
// the type of a starting value, for a field that doesn't say
export function typeOfValue(value?: Node): string {
    if (value?.type === "new_expression") return javaType(`${part(value, "constructor")?.text}${written(part(value, "type_arguments")) ?? ""}`);
    if (value?.type === "call" || value?.type === "call_expression") {
        const called = (part(value, "function") ?? named(value)[0])?.text ?? "";
        return /^(\w+\.)*[A-Z]\w*$/.test(called) ? javaType(called) : "Object";
    }
    return LITERALS[value?.type ?? ""] ?? "Object";
}
export const baseName = (source: string) => source.replace(/[<([{].*$/s, "").split(/::|\\|\./).pop()!.replace(/^[&*?\s]+/, "").trim();

export const accessOf = (list: string[], fallback: Access = "public"): Access =>
    (["public", "private", "protected"] as const).find((a) => list.includes(a)) ?? (list.includes("internal") ? "package" : fallback);
export const modsOf = (list: string[]): Modifier[] => {
    const known: Record<string, Modifier> = {
        static: "static", abstract: "abstract", final: "final", readonly: "final", synchronized: "synchronized", native: "native",
        external: "native", transient: "transient", volatile: "volatile", default: "default",
    };
    return [...new Set(list.flatMap((word) => (Object.hasOwn(known, word) ? known[word]! : [])))];
};

export const member = (name: string, access: Access, mods: Modifier[], type: string, params?: Param[]): Member => ({
    access, name, type, ...(mods.length ? { mods } : {}), ...(params ? { params } : {}),
});
export const found = (id: string, kind: Kind, more: Partial<Found> = {}): Found => ({
    id, kind, constants: [], fields: [], methods: [], parents: [], ...more,
});
export const extending = (names: string[]) => names.map((name) => ({ name: baseName(name), type: "extends" as const }));
export const implementing = (names: string[]) => names.map((name) => ({ name: baseName(name), type: "implements" as const }));
