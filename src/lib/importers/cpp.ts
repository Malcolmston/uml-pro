import type { Node } from "web-tree-sitter";
import { all, baseName, found, javaType, kids, member, named, nameOf, part, parts, words, type Importer } from "./syntax";
import type { Access, Member } from "../uml";

// "const char *(&name)[4]" keeps the name several layers down, with parts of the type on the way
function unwrap(n?: Node) {
    let at = n, pointer = false, array = false, code: Node | undefined;
    while (at && /_declarator$/.test(at.type)) {
        // in "void (*run)(int)" the function is what run points at
        if (at.type === "function_declarator") code = at;
        else if (code && /^(pointer|parenthesized)_declarator$/.test(at.type)) return { name: name(at), type: () => "Object" };
        else if (at.type === "pointer_declarator") pointer = true;
        else if (at.type === "array_declarator") array = true;
        at = part(at, "declarator") ?? named(at).pop();
    }
    const type = (base?: Node) => {
        const text = javaType(base, "void");
        if (text === "char" && (pointer || array)) return "String";
        return (text === "void" && pointer ? "Object" : text) + (array ? "[]" : "");
    };
    return { name: at?.text ?? "", code, pointer, type };
}
const name = (n: Node): string => all(n, "identifier", "field_identifier")[0]?.text ?? "";

const paramsOf = (n: Node) =>
    kids(part(n, "parameters"), "parameter_declaration", "optional_parameter_declaration", "variadic_parameter_declaration")
        .filter((p) => p.text !== "void").map((p, i) => {
            const { name, type } = unwrap(part(p, "declarator"));
            return { name: /^\w+$/.test(name) ? name : `arg${i + 1}`, type: type(part(p, "type")) };
        });

// what is in a class, including what templates and #if blocks wrap up
const membersIn = (body?: Node): Node[] =>
    named(body).flatMap((m) => (/^(template_declaration$|preproc_(if|else|elif))/.test(m.type) ? membersIn(m) : [m]));

// "typedef struct {...} Name" puts the name at the end; Name<int> only adjusts another class
const nameFor = (n: Node) => {
    const typedef = n.parent?.type === "type_definition" ? part(n.parent, "declarator") : undefined;
    if (typedef?.type === "type_identifier") return typedef.text;
    return part(n, "name")?.type === "template_type" ? "" : baseName(nameOf(n));
};

export const cpp: Importer = (root) => [
    ...all(root, "class_specifier", "struct_specifier", "union_specifier").filter((n) => part(n, "body") && nameFor(n)).map((n) => {
        const id = nameFor(n);
        const isStruct = n.type !== "class_specifier";
        let access: Access = isStruct ? "public" : "private";
        const fields: Member[] = [];
        const methods: Member[] = [];

        for (const m of membersIn(part(n, "body"))) {
            if (m.type === "access_specifier") access = m.text.replace(":", "").trim() as Access;
            const type = part(m, "type");
            // without a type it is a constructor, a destructor or a macro
            if (!type || !["field_declaration", "function_definition", "declaration"].includes(m.type)) continue;
            const isStatic = words(m, "storage_class_specifier").includes("static");
            for (const declarator of parts(m, "declarator").map(unwrap)) {
                const { name, code } = declarator;
                if (name === id || !/^\w+$/.test(name)) continue; // constructors and operators
                if (code) {
                    const isPure = /=\s*0\s*;?\s*$/.test(m.text);
                    const result = kids(code, "trailing_return_type")[0];
                    methods.push(member(name, access, [...(isStatic ? ["static" as const] : []), ...(isPure ? ["abstract" as const] : [])],
                        result ? javaType(named(result)[0]) : declarator.type(type), paramsOf(code)));
                } else {
                    const isFinal = isStruct || (!declarator.pointer && words(m, "type_qualifier").some((w) => w === "const" || w === "constexpr"));
                    fields.push(member(name, access, [...(isStatic ? ["static" as const] : []), ...(isFinal ? ["final" as const] : [])], declarator.type(type)));
                }
            }
        }
        const pure = methods.filter((m) => m.mods?.includes("abstract")).length;
        const isInterface = pure > 0 && pure === methods.length && !fields.length;
        const bases = named(kids(n, "base_class_clause")[0]).filter((b) => !["access_specifier", "virtual"].includes(b.type));
        return found(id, isInterface ? "interface" : pure ? "abstract" : isStruct ? "record" : "class", {
            fields,
            methods: isInterface ? methods.map((m) => ({ ...m, mods: undefined })) : methods,
            parents: bases.map((b) => ({ name: baseName(b.text) })),
        });
    }),
    ...all(root, "enum_specifier").filter((n) => part(n, "body") && nameFor(n)).map((n) =>
        found(nameFor(n), "enum", { constants: kids(part(n, "body"), "enumerator").map(nameOf) })),
];
