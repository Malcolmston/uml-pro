import type { Node } from "web-tree-sitter";
import { accessOf, all, extending, found, implementing, javaType, kid, kids, member, modifiersOf, modsOf, named, nameOf, part, parts, type Importer } from "./syntax";

const KINDS = {
    class_declaration: "class", interface_declaration: "interface", enum_declaration: "enum",
    record_declaration: "record", annotation_type_declaration: "annotation",
} as const;

// "int a[]" and "int f()[]" put the brackets after the name
const typeOf = (n: Node, holder = n) => javaType(part(n, "type")) + (part(holder, "dimensions")?.text.replace(/[^[\]]/g, "") ?? "");
const paramMods = (n: Node) => (modifiersOf(n).includes("final") ? { mods: ["final"] } : {});
const paramsOf = (n: Node) =>
    kids(part(n, "parameters"), "formal_parameter", "spread_parameter").map((p) =>
        p.type === "spread_parameter"
            ? { name: nameOf(kid(p, "variable_declarator")), type: `${javaType(named(p).find((c) => c.type !== "modifiers"))}[]`, ...paramMods(p) }
            : { name: nameOf(p), type: typeOf(p), ...paramMods(p) });

export const java: Importer = (root) => {
    const pkg = kid(kid(root, "package_declaration"), "scoped_identifier", "identifier")?.text;

    return all(root, ...Object.keys(KINDS)).map((n) => {
        const kind = KINDS[n.type as keyof typeof KINDS];
        const isInterface = kind === "interface";
        const body = part(n, "body");
        const members = [...named(body), ...named(kid(body, "enum_body_declarations"))];
        const isAbstract = kind === "class" && modifiersOf(n).includes("abstract");
        const typeList = (parent?: Node) => named(kid(parent, "type_list")).map((t) => t.text);

        return found(nameOf(n), isAbstract ? "abstract" : kind, {
            package: pkg,
            constants: kids(body, "enum_constant").map(nameOf),
            fields: [
                ...(kind === "record" ? paramsOf(n).map((p) => member(p.name, "private", ["final"], p.type)) : []),
                ...members.filter((m) => m.type === "annotation_type_element_declaration").map((m) => member(nameOf(m), "public", ["final"], typeOf(m))),
                ...members.filter((m) => m.type === "field_declaration" || m.type === "constant_declaration").flatMap((m) => {
                    const mods = modifiersOf(m);
                    return parts(m, "declarator").map((d) =>
                        member(nameOf(d), accessOf(mods, isInterface ? "public" : "package"), modsOf(isInterface ? ["static", "final"] : mods), typeOf(m, d)));
                }),
            ],
            methods: members.filter((m) => m.type === "method_declaration").map((m) => {
                const mods = modifiersOf(m);
                return member(nameOf(m), accessOf(mods, isInterface ? "public" : "package"), modsOf(mods), typeOf(m), paramsOf(m));
            }),
            parents: [
                ...extending([...named(part(n, "superclass")).map((t) => t.text), ...typeList(kid(n, "extends_interfaces"))]),
                ...implementing(typeList(part(n, "interfaces"))),
            ],
        });
    });
};
