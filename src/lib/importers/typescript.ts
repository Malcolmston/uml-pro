import type { Node } from "web-tree-sitter";
import { accessOf, all, directlyIn, extending, found, implementing, javaType, kid, kids, member, modsOf, named, nameOf, part, typeOfValue, words, type Importer } from "./syntax";

const PARAMS = ["required_parameter", "optional_parameter", "identifier", "assignment_pattern", "rest_pattern"];
const clean = (name: string) => name.replace(/^["'#]|["']$/g, "");
const optional = (n: Node, type: string) => (words(n, "?").length && type !== "Object" && !type.startsWith("Optional") ? javaType(`${type}?`) : type);
const typeOf = (n: Node | undefined, fallback?: string) => javaType(part(n, "type"), fallback);

const paramsOf = (n: Node) =>
    [...kids(n, "identifier").filter((p) => p.id === part(n, "parameter")?.id), ...kids(part(n, "parameters"), ...PARAMS)].flatMap((p, i) => {
        const pattern = part(p, "pattern") ?? part(p, "left") ?? p;
        if (pattern.text === "this") return []; // only says what "this" is
        const name = pattern.text.match(/^(?:\.\.\.)?([\w$]+)$/)?.[1] ?? (i ? `options${i + 1}` : "options");
        return { node: p, name, type: optional(p, typeOf(p, typeOfValue(part(p, "value") ?? part(p, "right")))) };
    });
// JavaScript's grammar calls a field's name "property"
const labelOf = (n: Node) => nameOf(n) || part(n, "property")?.text || "";
const modifiers = (n: Node) => words(n, "accessibility_modifier", "static", "readonly", "abstract");
// "run = () => {...}" is a method too, with its parameters in the value
const method = (m: Node, code = m) => {
    const mods = modifiers(m);
    const isPrivate = labelOf(m).startsWith("#");
    return member(clean(labelOf(m)), isPrivate ? "private" : accessOf(mods), modsOf([...mods, ...(m.type === "abstract_method_signature" ? ["abstract"] : [])]),
        javaType(part(code, "return_type"), "Object"), paramsOf(code).map(({ name, type }) => ({ name, type })));
};

const FUNCTIONS = ["arrow_function", "function_expression", "function"];
const isFunction = (f: Node) => FUNCTIONS.includes(part(f, "value")?.type ?? "");
// not [Symbol.iterator] and other names worked out as the code runs
const hasName = (m: Node) => (part(m, "name") ?? part(m, "property"))?.type !== "computed_property_name";
// "const A = class {...}" and "exports.A = class {...}"
const holderOf = (n: Node) => (nameOf(n.parent) || part(n.parent, "left")?.text.split(".").pop() || "").replace(/^(exports|default)$/, "");

export const typescript: Importer = (root) => {
    const classes = classesIn(root);
    // an interface with the same name only adds to the class
    return [...classes, ...othersIn(root).filter((f) => !classes.some((c) => c.id === f.id))];
};

const classesIn = (root: Node) =>
    all(root, "class_declaration", "abstract_class_declaration", "class").filter((n) => part(n, "body")).map((n) => {
        const body = part(n, "body");
        const heritage = kid(n, "class_heritage");
        const extended = kid(heritage, "extends_clause");
        // plain JavaScript has no "implements", so read the comment above the class
        const before = (n.parent?.type === "export_statement" ? n.parent : n).previousNamedSibling;
        const noted = before?.type === "comment" ? [...before.text.matchAll(/@implements\s*\{(\w+)/g)].map((m) => m[1]!) : [];
        const written = kids(body, "method_definition", "abstract_method_signature").filter(hasName);
        // a line without a body is an overload, or all there is in a .d.ts file
        const methods = [...written, ...kids(body, "method_signature").filter((s) => hasName(s) && !written.some((m) => nameOf(m) === nameOf(s)))];
        const constructor = methods.find((m) => nameOf(m) === "constructor");
        const accessors = methods.filter((m) => words(m, "get", "set").length);
        const definitions = kids(body, "public_field_definition", "field_definition").filter(hasName);
        const canSet = (m: Node) => accessors.some((a) => words(a, "set").length && nameOf(a) === nameOf(m));
        const getters = accessors.filter((m) => words(m, "get").length || !accessors.some((a) => words(a, "get").length && nameOf(a) === nameOf(m)));

        const fields = [
            ...definitions.filter((f) => !isFunction(f)).map((f) => {
                const name = labelOf(f);
                const mods = modifiers(f);
                return member(clean(name), name.startsWith("#") ? "private" : accessOf(mods), modsOf(mods), optional(f, typeOf(f, typeOfValue(part(f, "value")))));
            }),
            // "constructor(private name: string)" declares a field too
            ...(constructor ? paramsOf(constructor) : []).filter((p) => words(p.node, "accessibility_modifier", "readonly").length).map((p) => {
                const mods = words(p.node, "accessibility_modifier", "readonly");
                return member(p.name, accessOf(mods), modsOf(mods), p.type);
            }),
            ...getters.map((m) => member(clean(nameOf(m)), nameOf(m).startsWith("#") ? "private" : accessOf(modifiers(m)),
                [...modsOf(modifiers(m)), ...(canSet(m) ? [] : ["final" as const])], javaType(part(m, "return_type"), paramsOf(m)[0]?.type))),
        ];
        const assigned = constructor ? all(constructor, "assignment_expression").filter((a) => directlyIn(a, constructor, "function_declaration", "function_expression", "function", "class_body")) : [];
        const taken = new Set([...definitions, ...methods].map((m) => clean(labelOf(m))));
        for (const a of assigned) {
            const name = part(a, "left")?.text.match(/^this\.#?([\w$]+)$/)?.[1];
            if (name && !taken.has(name) && !fields.some((f) => f.name === name)) fields.push(member(name, name.startsWith("_") ? "private" : "public", [], typeOfValue(part(a, "right"))));
        }
        return found(nameOf(n) || holderOf(n), n.type === "abstract_class_declaration" ? "abstract" : "class", {
            fields,
            methods: [
                ...methods.filter((m) => nameOf(m) !== "constructor" && !words(m, "get", "set").length).map((m) => method(m)),
                ...definitions.filter(isFunction).map((f) => method(f, part(f, "value"))),
            ],
            parents: [
                ...extending(extended ? [part(extended, "value")?.text ?? ""] : named(heritage).filter((h) => !h.type.endsWith("_clause")).map((h) => h.text)),
                ...implementing([...named(kid(heritage, "implements_clause")).map((t) => t.text), ...noted]),
            ],
        });
    });

const othersIn = (root: Node) => [
    ...all(root, "interface_declaration", "type_alias_declaration").flatMap((n) => {
        const whole = part(n, "body") ?? part(n, "value");
        // type A = B & {...}
        const pieces = whole?.type === "intersection_type" ? all(whole, "object_type").filter((o) => directlyIn(o, whole, "object_type", "type_arguments", "function_type")) : whole ? [whole] : [];
        if (!pieces.some((b) => ["interface_body", "object_type"].includes(b.type))) return [];
        const members = (...types: string[]) => pieces.flatMap((b) => kids(b, ...types)).filter(hasName);
        const others = whole?.type === "intersection_type" ? all(whole, "type_identifier").filter((t) => directlyIn(t, whole, "object_type", "type_arguments", "function_type")) : [];
        return found(nameOf(n), "interface", {
            fields: [
                ...members("property_signature").map((f) => member(clean(nameOf(f)), "public", modsOf(modifiers(f)), optional(f, typeOf(f)))),
                ...members("method_signature").filter((m) => words(m, "get").length).map((m) => member(clean(nameOf(m)), "public", ["final"], javaType(part(m, "return_type")))),
            ],
            methods: members("method_signature").filter((m) => !words(m, "get", "set").length).map((m) => method(m)),
            parents: extending([...named(kid(n, "extends_type_clause", "extends_clause")), ...others].map((t) => t.text)),
        });
    }),
    ...all(root, "enum_declaration").map((n) => found(nameOf(n), "enum", {
        constants: named(part(n, "body")).filter((c) => c.type !== "comment").map((c) => clean(part(c, "name")?.text ?? c.text)),
    })),
    // const Role = Object.freeze({...}) is the usual JavaScript enum
    ...all(root, "variable_declarator").flatMap((n) => {
        const value = part(n, "value");
        if (part(value, "function")?.text !== "Object.freeze" || !/^[A-Z]/.test(nameOf(n))) return [];
        const entries = kids(kid(part(value, "arguments"), "object"), "pair");
        return entries.length ? found(nameOf(n), "enum", { constants: entries.map((e) => clean(part(e, "key")?.text ?? "")) }) : [];
    }),
];
