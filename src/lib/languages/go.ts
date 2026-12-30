import { typeWriter } from "../types";
import { cap, isStatic, type Member } from "../uml";
import { block, escaper, file, type Context, type Language } from "./context";

const safe = escaper("break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var _", (n) => `${n}_`);
const key = (a: string) => (/^(\[\]|map\[)/.test(a) ? "any" : a); // a slice or a map can't be a key
const writer = (c: Context) => typeWriter({
    byte: "int8", short: "int16", int: "int", long: "int64", float: "float32", double: "float64", BigDecimal: "float64", BigInteger: "int64",
    boolean: "bool", char: "rune", String: "string", UUID: "string", void: "", Object: "any", Instant: "time.Time", Duration: "time.Duration",
    List: (a) => `[]${a}`, "[]": (a) => `[]${a}`, Set: (a) => `map[${key(a)}]struct{}`, Map: (k, v) => `map[${key(k)}]${v}`, Optional: (a) => (a.startsWith("*") ? a : `*${a}`),
}, (name) => (["interface", "enum"].includes(c.find(name)?.kind ?? "interface") ? name : `*${name}`));

// a capital letter is what makes a name public
const name = (m: Member) => safe(m.access === "public" ? cap(m.name) : m.name.charAt(0).toLowerCase() + m.name.slice(1));

export const go: Language = {
    id: "go", label: "Go", aceMode: "golang", extensions: ["go"], color: "#0E7490",
    stubs: ["default", "abstract"],
    generate(c) {
        const { id, kind } = c;
        const type = writer(c);
        const params = (list: Member["params"] = []) => list.map((p) => `${safe(p.name)} ${type(p.type)}`).join(", ");
        const methods = c.methodsOf();
        // a parent is a field too, and it has the parent's name
        const methodName = (m: Member) => (c.isRelative(name(m)) ? `${name(m)}_` : name(m));
        const fieldName = (f: Member) => name({ ...f, name: c.fieldName(f, name) + (c.isRelative(name(f)) ? "_" : "") });
        const signature = (m: Member) => `(${params(m.params)})${type(m.type) ? ` ${type(m.type)}` : ""}`;
        const func = (head: string, m: Member) => block(`func ${head}${signature(m)}`, type(m.type) ? ['panic("TODO")'] : []);

        const statics = [
            c.statics.map((f) => `var ${f.access === "public" ? id : id.charAt(0).toLowerCase() + id.slice(1)}${cap(c.fieldName(f))} ${type(f.type)}`),
            ...methods.filter(isStatic).map((m) => func(`${id}${cap(m.name)}`, m)),
        ];

        let code: string[][];
        if (kind === "interface") {
            code = [block(`type ${id} interface`, [
                ...c.interfaces,
                ...methods.filter((m) => !isStatic(m) && m.access !== "private").map((m) => `${methodName(m)}${signature(m)}`),
            ])];
        } else {
            const receiver = id.charAt(0).toLowerCase();
            const own = methods.filter((m) => !isStatic(m)).map((m) => func(`(${m.params?.some((p) => p.name === receiver) ? receiver.repeat(2) : receiver} ${kind === "enum" ? "" : "*"}${id}) ${methodName(m)}`, m));
            if (kind === "enum") {
                code = [
                    [`type ${id} int`],
                    block("const", c.constants.map((v, i) => `${id}${v}${i ? "" : ` ${id} = iota`}`), " (", ")"),
                    ...own,
                ];
            } else {
                const struct = block(`type ${id} struct`, [
                    ...(c.superclass ? [c.superclass] : []),
                    ...c.instance.map((f) => `${fieldName(f)} ${type(f.type)}`),
                ]);
                const parent = c.superclass && c.superArgs.length
                    ? [`${c.superclass}: *New${c.superclass}(${c.superArgs.map((f) => safe(f.name)).join(", ")}),`]
                    : [];
                const all = [...c.inherited, ...c.instance];
                const constructor = all.length
                    ? block(`func New${id}(${all.map((f) => `${safe(f.name)} ${type(f.type)}`).join(", ")}) *${id}`, [
                        `return &${id}{`, ...[...parent, ...c.instance.map((f) => `${fieldName(f)}: ${safe(f.name)},`)].map((l) => `    ${l}`), "}",
                    ])
                    : [];
                // the compiler checks that the struct really has the interface's methods
                const checks = c.interfaces.map((i) => `var _ ${i} = (*${id})(nil)`);
                code = [struct, checks, constructor, ...own];
            }
        }
        const chunks = [...code, ...statics];
        return file(["package model"], /\btime\./.test(chunks.flat().join("\n")) ? ['import "time"'] : [], ...chunks)
            .replace(/^( {4})+/gm, (spaces) => "\t".repeat(spaces.length / 4));
    },
};
