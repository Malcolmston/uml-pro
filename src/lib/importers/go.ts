import type { Node } from "web-tree-sitter";
import { all, baseName, found, javaType, kid, kids, member, nameOf, part, parts, type Found, type Importer } from "./syntax";

const access = (name: string) => (/^[A-Z]/.test(name) ? "public" as const : "private" as const);
const lower = (name: string) => (name.replace(/^[A-Z][A-Z0-9]*(?![a-z0-9])|^[A-Z]/, (s) => s.toLowerCase()));
const paramsOf = (n: Node) =>
    kids(part(n, "parameters"), "parameter_declaration", "variadic_parameter_declaration").flatMap((p, i) => {
        const type = p.type === "variadic_parameter_declaration" ? `List<${javaType(part(p, "type"))}>` : javaType(part(p, "type"));
        const names = parts(p, "name").map((x) => x.text);
        return (names.length ? names : [`arg${i + 1}`]).map((name) => ({ name, type }));
    });
// with several results, the first is the value and the rest are usually an error
const resultOf = (n: Node) => {
    const result = part(n, "result");
    return javaType(result?.type === "parameter_list" ? part(kid(result, "parameter_declaration"), "type") : result, "void");
};
const method = (n: Node) => member(lower(nameOf(n)), access(nameOf(n)), [], resultOf(n), paramsOf(n));

// the names in a const block that belong to a type; a line without a type repeats the one above
function constantsOf(block: Node, id: string) {
    let type: string | undefined;
    return kids(block, "const_spec").flatMap((c) => {
        if (part(c, "type") || part(c, "value")) type = part(c, "type")?.text;
        return type === id ? parts(c, "name").map((n) => n.text).filter((name) => /^\w/.test(name) && name !== "_") : [];
    });
}

export const go: Importer = (root) => {
    const methods = all(root, "method_declaration").map((m) => ({ m, id: baseName(part(kid(part(m, "receiver"), "parameter_declaration"), "type")?.text ?? "") }));
    const types: Found[] = all(root, "type_spec").flatMap((n) => {
        const type = part(n, "type");
        const id = nameOf(n);
        if (type?.type === "struct_type") {
            const fields = kids(kid(type, "field_declaration_list"), "field_declaration");
            return found(id, "class", {
                fields: fields.flatMap((f) => parts(f, "name").filter((x) => x.text !== "_").map((x) => member(lower(x.text), access(x.text), [], javaType(part(f, "type"))))),
                // a struct placed inside another without a name is as close as Go gets to inheritance
                parents: fields.filter((f) => !part(f, "name")).map((f) => ({ name: baseName(part(f, "type")?.text ?? "") })),
            });
        }
        if (type?.type === "interface_type") {
            return found(id, "interface", {
                methods: kids(type, "method_spec", "method_elem").map(method),
                parents: kids(type, "constraint_elem", "type_elem", "interface_type_name").map((p) => ({ name: baseName(p.text), type: "extends" as const })),
            });
        }
        const names = all(root, "const_declaration").flatMap((c) => constantsOf(c, id));
        if (names.length) return found(id, "enum", { constants: names.map((name) => (new RegExp(`^${id}[A-Za-z_]`).test(name) ? name.slice(id.length) : name)) });
        // "type ID string" is only worth showing when it has methods
        return methods.some((m) => m.id === id) ? found(id, "class") : [];
    });
    // these can be in another file than the type
    const extras = methods.map(({ m, id }) => found(id, "class", { part: "extra", methods: [method(m)] }));
    // var _ Payable = (*Employee)(nil)
    for (const v of all(root, "var_spec").filter((x) => nameOf(x) === "_")) {
        const target = part(v, "value")?.text.match(/\w+/)?.[0] ?? "";
        const name = baseName(part(v, "type")?.text ?? "");
        if (name) extras.push(found(target, "class", { part: "extra", parents: [{ name, type: "implements" }] }));
    }
    return [...types, ...extras];
};
