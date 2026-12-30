import { parseType, typeText } from "../types";
import { accessorsOf, has, isStatic, type Member } from "../uml";
import { block, escaper, file, qualifiedImports, zero, type Language } from "./context";

const type = (t?: string) => typeText(parseType(t));
const empty = zero({ number: "0", boolean: "false", other: "null" });
const safe = escaper("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient true false try void volatile while _", (n) => `${n}_`);
const packageName = (name: string) => name.split(".").map(safe).join(".");
// Object has these and doesn't let anyone replace them
const taken = escaper("getClass notify notifyAll wait", (n) => `${n}_`);
const methodName = (m: Member) => (m.params?.length ? safe(m.name) : taken(safe(m.name)));
const params = (m: Member) => (m.params ?? []).map((p) => `${p.mods?.includes("final") ? "final " : ""}${type(p.type)} ${safe(p.name)}`).join(", ");
// the modifiers Java takes; the others are only for the diagram
const FOR_FIELDS = ["static", "final", "transient", "volatile"];
const FOR_METHODS = ["static", "abstract", "final", "default", "synchronized", "native", "strictfp"];
const allowed = ({ mods = [], params }: Member) =>
    mods.filter((m) => (params ? FOR_METHODS : FOR_FIELDS).includes(m)
        && !(m === "volatile" && mods.includes("final")) && !(m === "strictfp" && mods.includes("native")));
const prefix = (m: Member) => [m.access === "package" ? "" : m.access, ...allowed(m)].filter(Boolean).join(" ");

export const java: Language = {
    id: "java", label: "Java", aceMode: "java", extensions: ["java"], color: "#C2410C",
    generate(c) {
        const { id, kind } = c;
        const node = { id, kind, level: 0, fields: c.fields, methods: c.methods };
        const nullary = kind === "interface";
        const signature = (m: Member) => `${prefix(m)} ${m.type ? `${type(m.type)} ` : ""}${methodName(m)}(${params(m)})`.trim();
        const assign = (m: Member) =>
            (m.params ?? []).map((p) => `${isStatic(m) ? id : "this"}.${safe(p.name)} = ${safe(p.name)};`);

        const field = (f: Member) => {
            const constant = nullary || (has(f, "final") && (isStatic(f) || kind === "enum"));
            return `${prefix(nullary ? { ...f, access: "package" } : f)} ${type(f.type)} ${safe(f.name)}${constant ? ` = ${empty(f.type)}` : ""};`.trim();
        };
        const method = (m: Member) => {
            const override = c.overrides(m) ? ["@Override"] : [];
            if (c.isAbstract(m) || has(m, "native")) return [...override, `${signature(m)};`];
            const body = type(m.type) === "void" ? [] : ['throw new UnsupportedOperationException("TODO");'];
            return [...override, ...block(signature(m), body)];
        };

        // the inherited fields go up to the parent's constructor, the rest are set here
        const own = c.instance.map((f) => f.name);
        const constructor = (m: Member, i: number, all: Member[]) => {
            const names = (m.params ?? []).map((p) => p.name);
            const isFull = i === all.length - 1;
            const up = c.superArgs.filter((f) => isFull || has(f, "final")).map((f) => f.name);
            return block(signature(m), [
                ...(up.length ? [`super(${up.map(safe).join(", ")});`] : []),
                ...names.filter((n) => own.includes(n)).map((n) => `this.${safe(n)} = ${safe(n)};`),
            ]);
        };

        const { getters = [], setters = [] } = accessorsOf(node, "java");
        const isWritten = (a: Member) => c.methods.some((m) => m.name === a.name && m.params?.length === a.params?.length);
        const isRecord = kind === "record";
        const header = [
            `public ${{ class: "class", abstract: "abstract class", interface: "interface", enum: "enum", record: "record", annotation: "@interface" }[kind]} ${id}`,
            isRecord ? `(${params({ access: "public", name: id, params: c.instance.map((f) => ({ name: f.name, type: f.type! })) })})` : "",
            c.superclass ? ` extends ${c.superclass}` : "",
            c.interfaces.length ? ` ${kind === "interface" ? "extends" : "implements"} ${c.interfaces.join(", ")}` : "",
        ].join("");

        const chunks = kind === "annotation"
            ? [c.fields.map((f) => `${type(f.type)} ${safe(f.name)}();`)]
            : [
                kind === "enum" ? [`${c.constants.map(safe).join(", ")};`] : [],
                (isRecord ? c.statics : c.fields).map(field),
                ...(isRecord ? [] : c.constructors.map(constructor)),
                ...getters.flatMap((g, i) => (isWritten(g) ? [] : [block(signature(g), [`return ${safe(c.fields[i]!.name)};`])])),
                ...setters.filter((s) => !isWritten(s)).map((s) => block(signature(s), assign(s))),
                ...c.methods.map(method),
            ];
        const body = chunks.filter((x) => x.length).flatMap((x, i) => (i ? ["", ...x] : x));
        return file(
            c.package ? [`package ${packageName(c.package)};`] : [],
            qualifiedImports(c).map((name) => `import ${packageName(name)};`),
            body.length ? block(header, body) : [`${header} {}`],
        );
    },
};
