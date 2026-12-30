import { angled, typeWriter } from "../types";
import { cap, has, isStatic, type Member } from "../uml";
import { block, escaper, file, isPlain, qualifiedImports, qualifier, spaced, type Language } from "./context";

const plainType = typeWriter({
    byte: "Byte", short: "Short", int: "Int", long: "Long", float: "Float", double: "Double", boolean: "Boolean", char: "Char",
    void: "Unit", Object: "Any", String: "String", List: (a) => `List<${a}>`, Set: (a) => `Set<${a}>`, Map: (k, v) => `Map<${k}, ${v}>`,
    Optional: (a) => (a.endsWith("?") ? a : `${a}?`), "[]": (a) => `Array<${a}>`,
    UUID: "java.util.UUID", Instant: "java.time.Instant", Duration: "java.time.Duration",
    BigDecimal: "java.math.BigDecimal", BigInteger: "java.math.BigInteger", CompiledScript: "javax.script.CompiledScript",
}, angled);
const reserved = escaper("as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while", (n) => `\`${n}\``);
const safe = (name: string) => (isPlain(name) && !name.includes("$") ? reserved(name) : `\`${name}\``);
const visibility = ({ access }: Member) => (access === "public" ? "" : access === "package" ? "internal " : `${access} `);
// Java's Object has these and doesn't let anyone replace them
const taken = escaper("getClass notify notifyAll wait", (n) => `${n}_`);
// what every class already has from Any
const ANY = ["toString/0", "hashCode/0", "equals/1"];
const packageName = (name: string) => name.split(".").map(safe).join(".");
const BUILT_IN = Object.fromEntries([
    ...["Any", "Array", "String", "Byte", "Short", "Int", "Long", "Float", "Double", "Boolean", "Char", "Unit"].map((n) => [n, `kotlin.${n}`]),
    ...["List", "Set", "Map"].map((n) => [n, `kotlin.collections.${n}`]),
]);

export const kotlin: Language = {
    id: "kotlin", label: "Kotlin", aceMode: "kotlin", extensions: ["kt", "kts"], color: "#7E22CE",
    keeps: (m) => !/[.;\/\\<>:[\]`\r\n]/.test(m.name) && !!m.name.trim(),
    generate(c) {
        const { id, kind } = c;
        const qualified = qualifier(c, BUILT_IN);
        const type = (text?: string) => qualified(plainType(text));
        const params = (m: Member) => (m.params ?? []).map((p) => `${safe(p.name)}: ${type(p.type)}`).join(", ");
        const inHeader = kind !== "enum" && kind !== "interface";

        // a property already has a getter and a setter, so it hides itself when those are written as methods too
        const property = (f: Member) => {
            const same = (m: Member) => (m.name === `get${cap(f.name)}` && !m.params?.length) || (m.name === `set${cap(f.name)}` && m.params?.length === 1);
            const clashes = f.name === "class" || c.family.some((n) => n.methods?.some(same));
            const access = kind === "interface" ? "" : c.implementsField(f) && !isStatic(f) ? "override " : visibility(clashes ? { ...f, access: "private" } : f);
            return `${access}${has(f, "final") || kind === "interface" ? "val" : "var"} ${safe(f.name)}: ${type(f.type)}`;
        };

        const method = (m: Member) => {
            const result = type(m.type);
            const isAny = !isStatic(m) && ANY.includes(`${m.name}/${m.params?.length ?? 0}`);
            const modifier =
                c.overrides(m) || isAny ? (c.isAbstract(m) && kind === "abstract" ? "abstract override " : "override ")
                : kind === "interface" ? ""
                : c.isAbstract(m) ? "abstract "
                : has(m, "native") ? "external "
                : c.extended && !has(m, "final") && !isStatic(m) && m.access !== "private" ? "open "
                : "";
            const body = c.isAbstract(m) || has(m, "native") ? "" : result === "Unit" ? " {}" : " = TODO()";
            return `${visibility(m)}${modifier}fun ${m.params?.length ? safe(m.name) : taken(safe(m.name))}(${isAny && m.name === "equals" ? `${safe(m.params![0]!.name)}: Any?` : params(m)})${result === "Unit" ? "" : `: ${result}`}${body}`;
        };

        const args = [
            ...c.inherited.map((f) => `${safe(f.name)}: ${type(f.type)}`),
            ...c.instance.map((f) => (c.inheritsField(f) ? `${safe(f.name)}: ${type(f.type)}` : kind === "annotation" ? `val ${safe(f.name)}: ${type(f.type)}` : property(f))),
        ];
        const parents = [
            ...(c.superclass ? [`${c.superclass}(${c.superArgs.map((f) => safe(f.name)).join(", ")})`] : []),
            ...c.interfaces,
        ];
        const keyword = {
            class: c.extended ? "open class" : "class", abstract: "abstract class", interface: "interface", enum: "enum class",
            record: c.instance.length ? "data class" : "class", annotation: "annotation class",
        }[kind];
        const header = `${keyword} ${id}${inHeader && args.length ? `(${args.join(", ")})` : ""}${parents.length ? ` : ${parents.join(", ")}` : ""}`;

        const methods = c.methodsOf(undefined, (m) => (m.params ?? []).map((p) => type(p.type).replace(/<(?!.*Array<).*>|\?/g, "")).join());
        const companion = [
            ...c.statics.map((f) => `${property(f)} = TODO()`),
            ...methods.filter(isStatic).map(method),
        ];
        const body = kind === "annotation" ? [] : spaced([
            kind === "enum" ? [`${c.constants.map(safe).join(", ")};`] : [],
            inHeader ? [] : c.instance.map((f) => `${property(f)}${kind === "enum" ? " = TODO()" : ""}`),
            ...methods.filter((m) => !isStatic(m)).map((m) => [method(m)]),
            companion.length ? block("companion object", companion) : [],
        ]);
        return file(
            c.package ? [`package ${packageName(c.package)}`] : [],
            qualifiedImports(c, false).map((name) => `import ${packageName(name)}`),
            body.length ? block(header, body) : [header],
        );
    },
};
