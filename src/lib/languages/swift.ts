import { angled, namesIn, parseType, simplify, typeWriter, type TypeRef } from "../types";
import { has, instanceFields, isStatic, type Member, type UmlNode } from "../uml";
import { block, escaper, file, qualifier, spaced, zero, type Context, type Language } from "./context";

const safe = escaper("Any as associatedtype await break case catch class continue default defer deinit do else enum extension fallthrough false fileprivate for func guard if import in init inout internal is let nil operator precedencegroup private protocol public repeat rethrows return self static struct subscript super switch throw throws true try typealias var where while _", (n) => (n === "self" || n === "_" ? `${n}_` : `\`${n}\``));
const key = (a: string) => (/\b(any|Any)\b/.test(a) ? "AnyHashable" : a);
const writer = (c: Context) => typeWriter({
    byte: "Int8", short: "Int16", int: "Int", long: "Int64", float: "Float", double: "Double", BigDecimal: "Decimal", BigInteger: "Int64",
    boolean: "Bool", char: "Character", String: "String", UUID: "UUID", void: "Void", Object: "Any", Instant: "Date", Duration: "TimeInterval",
    List: (a) => `[${a}]`, "[]": (a) => `[${a}]`, Set: (a) => `Set<${key(a)}>`, Map: (k, v) => `[${key(k)}: ${v}]`,
    Optional: (a) => (a.startsWith("any ") ? `(${a})?` : `${a}?`),
}, (name, args) => (c.find(name)?.kind === "interface" ? `any ${name}` : angled(name, args)));
const BUILT_IN = Object.fromEntries([
    ...["Set", "String", "Character", "Int", "Float", "Double", "Bool"].map((n) => [n, `Swift.${n}`]),
    ...["Date", "UUID", "Decimal"].map((n) => [n, `Foundation.${n}`]),
]);
const empty = zero({ number: "0", boolean: "false", string: '""', list: "[]", set: "[]", map: "[:]", optional: "nil", other: "" });
const access = (m: Member) => ({ public: "public ", package: "", protected: "", private: "private " })[m.access];

export const swift: Language = {
    id: "swift", label: "Swift", aceMode: "swift", extensions: ["swift"], color: "#EA580C",
    stubs: ["abstract"],
    generate(c) {
        const { id, kind } = c;
        const write = writer(c);
        const qualified = qualifier(c, BUILT_IN);
        const type = (text?: string) => qualified(write(text));
        const hashes = needsHash(c);
        // a struct can't contain itself, and Swift can't hash one that has an "Any" in it
        const isStruct = (kind === "record" || kind === "annotation") && !holdsItself(c) && !(hashes && c.instance.some((f) => /\b(any|Any)\b/.test(type(f.type))));
        const params = (list: { name: string; type?: string }[] = []) => list.map((p) => `${safe(p.name)}: ${type(p.type)}`).join(", ");
        const result = (m: Member) => (type(m.type) === "Void" ? "" : ` -> ${type(m.type)}`);
        const fieldName = (f: Member) => safe(c.fieldName(f));
        const open = (kind === "class" || kind === "abstract") && c.extended;

        const method = (m: Member) => {
            if (kind === "interface") return [`func ${safe(m.name)}(${params(m.params)})${result(m)}`];
            const modifier =
                isStatic(m) ? `${c.overridesStatic(m) ? "override " : ""}${open && m.access !== "private" ? "class " : "static "}`
                : c.overrides(m) === "class" ? "override " : "";
            const body = c.isAbstract(m) ? [`fatalError("${m.name} must be overridden")`] : result(m) ? ['fatalError("TODO")'] : [];
            return block(`${access(m)}${modifier}func ${safe(m.name)}(${params(m.params)})${result(m)}`, body);
        };
        const field = (f: Member) => {
            if (kind === "interface") return `var ${fieldName(f)}: ${type(f.type)} { get }`;
            const declaration = `${access(f)}${isStatic(f) ? "static " : ""}${has(f, "final") || isStruct ? "let" : "var"} ${fieldName(f)}: ${type(f.type)}`;
            if (!isStatic(f)) return declaration;
            return empty(f.type) ? `${declaration} = ${empty(f.type)}` : declaration.replace(" let ", " var ") + "! = nil";
        };

        const labels = (list: Member[]) => list.map((f) => `${f.name}: ${type(f.type)}`).join();
        const all = labels([...c.inherited, ...c.instance]);
        const initializer = kind === "interface" || kind === "enum" || !c.instance.length ? [] : block(
            `${c.superclass && all === labels(c.superArgs) ? "override " : ""}public init(${params([...c.inherited, ...c.instance])})`,
            [
                ...c.instance.filter((f) => !c.inheritsField(f)).map((f) => `self.${fieldName(f)} = ${safe(f.name)}`),
                ...(c.superclass ? [`super.init(${c.superArgs.map((f) => `${safe(f.name)}: ${safe(f.name)}`).join(", ")})`] : []),
            ],
        );
        const parents = [...(kind === "enum" && c.constants.length ? ["String"] : []), ...(c.superclass ? [c.superclass] : []), ...c.ownInterfaces];
        const keyword = isStruct ? "struct" : { interface: "protocol", enum: "enum" }[kind as string] ?? (c.extended || kind === "abstract" ? "class" : "final class");
        const header = `public ${keyword} ${id}${parents.length ? `: ${parents.join(", ")}` : ""}`;
        const isProtocol = kind === "interface";
        const fields = kind === "enum" ? c.statics : isProtocol ? c.instance : c.fields.filter((f) => !c.inheritsField(f));
        const methods = c.methodsOf(undefined, (m) => (m.params ?? []).map((p) => `${p.name}: ${type(p.type)}`).join());
        // a protocol can't hold code, but an extension of it can
        const extension = !isProtocol ? [] : spaced([
            c.statics.map((f) => `static var ${fieldName(f)}: ${type(f.type)} { ${empty(f.type) || 'fatalError("TODO")'} }`),
            ...methods.filter((m) => !c.isAbstract(m)).map((m) => block(
                `${m.access === "private" ? "private " : ""}${isStatic(m) ? "static " : ""}func ${safe(m.name)}(${params(m.params)})${result(m)}`, result(m) ? ['fatalError("TODO")'] : [])),
        ]);
        const hashable = !hashes ? [] : isStruct ? [`extension ${id}: Hashable {}`] : block(`extension ${id}: Hashable`, [
            `public static func == (a: ${id}, b: ${id}) -> Bool { a === b }`,
            "public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }",
        ]);
        const needsInit = (kind === "class" || kind === "abstract") && !c.instance.length && !c.superclass;
        const code = block(header, spaced([
            c.constants.map((v) => `case ${safe(v.toLowerCase())} = "${v}"`),
            fields.map(field),
            initializer,
            needsInit ? ["public init() {}"] : [],
            ...methods.filter((m) => !isProtocol || (!isStatic(m) && m.access !== "private")).map(method),
        ]));
        return file(/\b(UUID|Date|Decimal|TimeInterval)\b/.test([...code, ...extension].join("\n")) ? ["import Foundation"] : [], code,
            extension.length ? block(`public extension ${id}`, extension) : [], hashable);
    },
};

// true for classes and structs that some type in the diagram uses in a set or as the key of a map
function needsHash(c: Context): boolean {
    const keys = new Set<string>();
    const add = (t: TypeRef) => {
        const node = c.find(t.name);
        if (node && !keys.has(node.id)) {
            keys.add(node.id);
            if (node.kind === "record") for (const f of instanceFields(node)) add(simplify(parseType(f.type)));
        }
        t.args.forEach(add);
    };
    const visit = (t: TypeRef) => {
        if (t.name === "Set" || t.name === "Map") add(t.args[0]!);
        t.args.forEach(visit);
    };
    for (const m of c.nodes.flatMap((n) => [...(n.fields ?? []), ...(n.methods ?? [])]))
        for (const text of [m.type, ...(m.params ?? []).map((p) => p.type)]) visit(simplify(parseType(text)));
    return c.kind !== "interface" && c.kind !== "enum" && keys.has(c.id) && !c.ancestors.some((a) => a.kind !== "interface" && keys.has(a.id));
}

// true for a record with a field that leads back to it
function holdsItself(c: Context): boolean {
    const seen = new Set<string>();
    const visit = (node?: UmlNode): boolean => !!node && instanceFields(node).some((f) => {
        const names = /\b(List|Set|Map|Array)\b|\[\]/.test(f.type ?? "") ? [] : namesIn(f.type).map((n) => c.find(n)).filter((n) => n?.kind === "record");
        return names.some((n) => n!.id === c.id || (!seen.has(n!.id) && (seen.add(n!.id), visit(n))));
    });
    return visit(c.find(c.id));
}

