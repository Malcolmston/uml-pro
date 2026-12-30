import type { Node } from "web-tree-sitter";
import { accessOf, all, baseName, found, javaType, kid, kids, member, modsOf, named, nameOf, part, words, type Importer } from "./syntax";

const KINDS = {
    class_declaration: "class", interface_declaration: "interface", enum_declaration: "enum",
    record_declaration: "record", struct_declaration: "record", record_struct_declaration: "record",
} as const;
const lower = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);
const plain = (name: string) => name.replace(/^@/, "");
const paramsOf = (n: Node) =>
    {
    const list = part(n, "parameters") ?? kid(n, "parameter_list");
    // "params string[] names" isn't wrapped up like the others
    const rest = kid(list, "array_type");
    return [
        ...kids(list, "parameter").map((p) => ({ name: plain(nameOf(p)), type: javaType(part(p, "type")) })),
        ...(rest ? [{ name: plain(nameOf(list)), type: javaType(rest) }] : []),
    ];
};

export const csharp: Importer = (root) =>
    all(root, ...Object.keys(KINDS)).map((n) => {
        const kind = KINDS[n.type as keyof typeof KINDS];
        const isInterface = kind === "interface";
        const body = part(n, "body");
        const parents = named(part(n, "bases") ?? kid(n, "base_list")).filter((b) => b.type !== "argument_list").map((b) => baseName(b.text));
        const spaces = [nameOf(kid(root, "file_scoped_namespace_declaration"))];
        for (let at = n.parent; at; at = at.parent) if (at.type === "namespace_declaration") spaces.splice(1, 0, nameOf(at));
        const pkg = spaces.filter(Boolean).join(".");

        return found(nameOf(n), words(n, "modifier").includes("abstract") ? "abstract" : parents.includes("Attribute") ? "annotation" : kind, {
            part: words(n, "modifier").includes("partial") ? "partial" : undefined,
            package: pkg ? pkg.toLowerCase() : undefined,
            constants: kids(body, "enum_member_declaration").map(nameOf),
            fields: [
                ...(kind === "record" ? paramsOf(n).map((p) => member(lower(p.name), "private", ["final"], p.type)) : []),
                ...kids(body, "field_declaration", "event_field_declaration").flatMap((f) => {
                    const mods = words(f, "modifier");
                    const declaration = kid(f, "variable_declaration");
                    return kids(declaration, "variable_declarator").filter((d) => kid(d, "identifier")).map((d) =>
                        member(plain(kid(d, "identifier")!.text), accessOf(mods, isInterface ? "public" : "private"), modsOf(mods.includes("const") ? [...mods, "static", "final"] : mods), javaType(part(declaration, "type"))));
                }),
                ...kids(body, "property_declaration").map((p) => {
                    const mods = words(p, "modifier");
                    const readOnly = !/\b(set|init)\b/.test(part(p, "accessors")?.text ?? "");
                    return member(lower(plain(nameOf(p))), accessOf(mods, isInterface ? "public" : "private"), modsOf([...mods, ...(readOnly && !isInterface ? ["readonly"] : [])]), javaType(part(p, "type")));
                }),
            ],
            methods: kids(body, "method_declaration").map((m) => {
                const mods = words(m, "modifier");
                const type = part(m, "type") ?? part(m, "returns");
                return member(lower(nameOf(m)), accessOf(mods, isInterface ? "public" : "private"), [
                    ...modsOf(mods), ...(isInterface && part(m, "body") && !mods.includes("static") ? ["default" as const] : []),
                ], javaType(type, "void"), paramsOf(m));
            }),
            parents: parents.filter((p) => p !== "Attribute").map((name) => ({ name, type: isInterface ? "extends" as const : undefined })),
        });
    });
