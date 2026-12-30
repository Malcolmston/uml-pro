import type { Node } from "web-tree-sitter";
import type { Access, Member } from "../uml";
import { all, baseName, found, kid, kids, member, named, nameOf, part, type Found, type Importer } from "./syntax";

const symbols = (call: Node) => named(part(call, "arguments")).filter((s) => /^(simple_symbol|string)$/.test(s.type)).map((s) => s.text.replace(/^:|["']/g, ""));
// "*" and "&" on their own have no name
const paramsOf = (n: Node) =>
    named(part(n, "parameters")).flatMap((p, i) => {
        if (p.type === "destructured_parameter") return { name: `arg${i + 1}`, type: "Object" };
        const name = (part(p, "name") ?? p).text.replace(/^[*&]+/, "");
        return /^\w+$/.test(name) ? { name, type: "Object" } : [];
    });
// the variables that "a = 1", "a ||= 1" and "a, b = 1, 2" set
const targets = (a: Node) => (part(a, "left")?.type === "left_assignment_list" ? named(part(a, "left")) : [part(a, "left")!]);
const ACCESS = ["private", "protected", "public"];

// Ruby doesn't write types down, so everything comes in as Object
function read(id: string, kind: Found["kind"], body: Node | undefined, fields: Member[] = [], inSelf = false): Found {
    const result = found(id, kind, { fields, part: "partial" }); // a class can be opened again anywhere
    const setters: string[] = [];
    let current: Access = "public";
    let isStatic = inSelf;

    const visit = (n: Node, access: Access) => {
        if (n.type === "identifier" && ACCESS.includes(n.text)) current = n.text as Access;
        if (n.type === "identifier" && n.text === "module_function") isStatic = true;
        if (n.type === "call" && !part(n, "receiver")) {
            const name = part(n, "method")?.text ?? "";
            const args = named(part(n, "arguments"));
            const mods = inSelf ? ["static" as const] : [];
            if (name === "include") result.parents.push(...args.map((a) => ({ name: baseName(a.text), type: kind === "interface" ? "extends" as const : "implements" as const })));
            if (name === "attr_reader") result.fields.push(...symbols(n).map((s) => member(s, access, [...mods, "final"], "Object")));
            if (name === "attr_accessor" || name === "attr_writer") result.fields.push(...symbols(n).map((s) => member(s, access, mods, "Object")));
            // "private def a", "private attr_reader :a" and "private :a"
            const wanted = name === "private_class_method" ? "private" : ACCESS.includes(name) ? name as Access : undefined;
            if (wanted) {
                args.filter((a) => ["method", "singleton_method", "call"].includes(a.type)).forEach((a) => visit(a, wanted));
                for (const m of [...result.methods, ...result.fields]) if (symbols(n).includes(m.name)) m.access = wanted;
            }
        }
        if (n.type === "assignment" && part(n, "left")?.type === "constant") {
            const name = part(n, "left")!.text;
            const made = part(n, "right");
            if (made?.type === "simple_symbol") result.constants.push(name);
            else if (!classMaker(made)) result.fields.push(member(name, "public", ["static", "final"], "Object"));
        }
        if (n.type === "assignment" && part(n, "left")?.type === "class_variable") result.fields.push(member(part(n, "left")!.text.slice(2), "private", ["static"], "Object"));
        if (n.type === "singleton_class") {
            const own = read(id, kind, part(n, "body"), [], true);
            result.fields.push(...own.fields);
            result.methods.push(...own.methods);
        }
        if (n.type !== "method" && n.type !== "singleton_method") return;
        const name = nameOf(n);
        if (part(n, "name")?.type === "setter") return void setters.push(name.replace(/\s*=$/, ""));
        if (name === "initialize") {
            for (const variable of all(n, "assignment", "operator_assignment").flatMap(targets).filter((x) => x.type === "instance_variable")) {
                const field = variable.text.slice(1);
                if (!result.fields.some((f) => f.name === field)) result.fields.push(member(field, "private", [], "Object"));
            }
        } else if (/^\w+[?!]?$/.test(name)) { // not operators such as ==
            const text = part(n, "body")?.text.trim();
            const isAbstract = kind !== "interface" && /^raise[ (]+NotImplementedError\b[^\n]*$/.test(text ?? "");
            const mods = n.type === "singleton_method" || isStatic ? ["static" as const] : isAbstract ? ["abstract" as const] : [];
            result.methods.push(member(name, access, mods, text ? "Object" : "void", paramsOf(n)));
        }
    };
    for (const n of named(body)) visit(n, n.type === "singleton_method" ? "public" : current);

    for (const name of setters) {
        const field = result.fields.find((f) => f.name === name);
        if (field) field.mods = field.mods?.filter((m) => m !== "final");
        else result.fields.push(member(name, "public", inSelf ? ["static"] : [], "Object"));
    }
    if (kind === "interface" && result.constants.length && !result.methods.length) result.kind = "enum";
    if (kind === "class" && result.methods.some((m) => m.mods?.includes("abstract"))) result.kind = "abstract";
    return result;
}

// Struct.new(:a) and Data.define(:a) make a record, and Class.new(Parent) a class
const classMaker = (call?: Node) => /^(Struct\.new|Data\.define|Class\.new)$/.exec(`${part(call, "receiver")?.text}.${part(call, "method")?.text}`)?.[0];
const recordFields = (call: Node) => symbols(call).map((s) => member(s, "public", ["final"], "Object"));

export const ruby: Importer = (root) => [
    ...all(root, "class").filter((n) => part(n, "name")).map((n) => {
        const superclass = named(part(n, "superclass"))[0];
        const isRecord = /^(Struct|Data)/.test(classMaker(superclass) ?? "");
        const parent = isRecord ? undefined : superclass?.text;
        const result = read(baseName(nameOf(n)), isRecord ? "record" : "class", part(n, "body"), isRecord ? recordFields(superclass!) : []);
        if (parent) result.parents.unshift({ name: baseName(parent), type: "extends" });
        return result;
    }),
    // a module that only holds classes is a namespace, not an interface
    ...all(root, "module").filter((n) => part(n, "name")).flatMap((n) => {
        const result = read(baseName(nameOf(n)), "interface", part(n, "body"));
        return kids(part(n, "body"), "class", "module").length && !result.methods.length ? [] : result;
    }),
    ...all(root, "assignment").flatMap((n) => {
        const call = part(n, "right");
        const maker = classMaker(call);
        if (!call || !maker || part(n, "left")?.type !== "constant") return [];
        const block = part(call, "block");
        const isRecord = maker !== "Class.new";
        const result = read(part(n, "left")!.text, isRecord ? "record" : "class", part(block, "body") ?? kid(block, "body_statement"), isRecord ? recordFields(call) : []);
        const parent = isRecord ? undefined : named(part(call, "arguments"))[0];
        if (parent) result.parents.unshift({ name: baseName(parent.text), type: "extends" });
        return result;
    }),
];
