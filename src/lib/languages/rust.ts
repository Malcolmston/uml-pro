import { angled, categoryOf, typeWriter } from "../types";
import { isStatic, type Member } from "../uml";
import { block, escaper, file, pascal, qualifier, snake, unmark, type Context, type Language } from "./context";

const safe = escaper("abstract as async await become box break const continue crate do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super trait true try type typeof unsafe unsized use virtual where while yield _", (n) => (/^(self|super|crate|_)$/.test(n) ? `${n}_` : `r#${n}`));
const writer = (c: Context) => typeWriter({
    byte: "i8", short: "i16", int: "i32", long: "i64", float: "f32", double: "f64", BigDecimal: "f64", BigInteger: "i128",
    boolean: "bool", char: "char", String: "String", UUID: "String", void: "()", Object: "Box<dyn std::any::Any>",
    Instant: "std::time::SystemTime", Duration: "std::time::Duration",
    List: (a) => `Vec<${a}>`, "[]": (a) => `Vec<${a}>`, Set: (a) => `HashSet<${a}>`, Map: (k, v) => `HashMap<${k}, ${v}>`, Optional: (a) => `Option<${a}>`,
}, (name, args) => {
    const kind = c.find(name)?.kind;
    if (kind === "interface") return `Box<dyn ${name}>`;
    return kind && kind !== "enum" ? `Box<${name}>` : angled(name, args); // boxed, so two classes can hold each other
});
const visibility = (m: Member) => ({ public: "pub ", package: "pub(crate) ", protected: "pub(crate) ", private: "" })[m.access];

export const rust: Language = {
    id: "rust", label: "Rust", aceMode: "rust", extensions: ["rs"], color: "#9A3412",
    fileName: snake,
    generate(c) {
        const { id, kind } = c;
        const write = writer(c);
        const qualified = qualifier(c, { Box: "std::boxed::Box", Vec: "std::vec::Vec", Option: "std::option::Option", String: "std::string::String" });
        const type = (text?: string) => qualified(write(text));
        const name = (m: { name: string }) => safe(snake(m.name));
        const params = (list: Member["params"] = []) => list.map((p) => `${name(p)}: ${type(p.type)}`);
        const signature = (m: Member) => {
            const result = type(m.type);
            return `fn ${isStatic(m) && m.name === "new" && kind !== "interface" ? "new_" : name(m)}(${[...(isStatic(m) ? [] : ["&self"]), ...params(m.params)].join(", ")})${result === "()" ? "" : ` -> ${result}`}`;
        };
        const body = (m: Member) => (type(m.type) === "()" ? [] : ["todo!()"]);
        const methods = c.methodsOf();

        let code: string[][];
        if (kind === "interface") {
            code = [block(`pub trait ${id}${c.interfaces.length ? `: ${c.interfaces.join(" + ")}` : ""}`, methods.flatMap((m) => {
                const where = isStatic(m) ? " where Self: Sized" : ""; // keeps "dyn Trait" possible
                return c.isAbstract(m) ? [`${signature(m)};`] : block(`${signature(m)}${where}`, body(m));
            }))];
        } else {
            // a trait's methods go in its own impl block, so find which trait each one came from
            const traits = c.ancestors.filter((a) => a.kind === "interface" && reaches(c, a.id));
            const traitOf = (m: Member) => (isStatic(m) ? undefined : traits.find((t) => c.methodsOf(t).some((other) => !isStatic(other) && other.name === m.name)));
            const constants = c.statics.map((f) => {
                const value = { number: /f(32|64)/.test(type(f.type)) ? "0.0" : "0", boolean: "false", string: "String::new()", list: "Vec::new()", optional: "None" }[categoryOf(f.type) as string];
                return value
                    ? `${visibility(f)}const ${snake(f.name).toUpperCase()}: ${type(f.type)} = ${value};`
                    : `// static ${snake(f.name)}: ${type(f.type)}`;
            });
            const instance = c.instance.filter((f) => !c.superArgs.some((o) => o.name === f.name)); // "base" has the rest
            const fields = [...(c.superclass ? [`pub base: ${c.superclass},`] : []), ...instance.map((f) => `${visibility(f)}${name(f)}: ${type(f.type)},`)];
            const all = [...c.inherited, ...c.instance];
            const base = c.superclass ? [`base: ${c.superclass}::new(${c.superArgs.map(name).join(", ")})`] : [];
            const constructor = kind === "enum" ? [] : block(`pub fn new(${params(all.map((f) => ({ name: f.name, type: f.type ?? "Object" }))).join(", ")}) -> Self`, [
                `Self { ${[...base, ...instance.map(name)].join(", ")} }`.replace("{  }", "{}"),
            ]);
            const own = methods.filter((m) => !traitOf(m)).flatMap((m) => block(`${visibility(m)}${signature(m)}`, body(m)));
            code = [
                kind === "enum"
                    ? ["#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]", ...block(`pub enum ${id}`, c.constants.map((v) => `${pascal(v) === "Self" ? "Self_" : pascal(v)},`))]
                    : block(`pub struct ${id}`, fields),
                constants.length + constructor.length + own.length ? block(`impl ${id}`, [...constants, ...constructor, ...own]) : [],
                ...traits.map((t) => block(
                    `impl ${t.id} for ${id}`,
                    // a method the class doesn't write itself comes from its parent, when it has one
                    c.methodsOf(t).filter((m) => !isStatic(m) && m.access !== "private").flatMap((wanted) => {
                        const mine = methods.find((m) => traitOf(m) === t && m.name === wanted.name);
                        if (mine) return block(signature(mine), body(mine));
                        if (wanted.mods?.includes("default")) return [];
                        const args = (wanted.params ?? []).map(name).join(", ");
                        const up = c.parentWith(wanted, t);
                        return block(signature(wanted), [up ? `self.${"base.".repeat(up)}${name(wanted)}(${args})` : "todo!()"]);
                    }),
                )),
            ];
        }
        const text = unmark(code.flat().join("\n"));
        const collections = ["HashMap", "HashSet"].filter((n) => text.includes(`${n}<`));
        return file(
            [
                ...(collections.length ? [`use std::collections::${collections.length > 1 ? `{${collections.join(", ")}}` : collections[0]};`] : []),
                ...c.nodes.filter((n) => n.id !== id && new RegExp(`\\b${n.id}\\b`).test(text)).map((n) => `use crate::${safe(snake(n.id))}::${n.id};`),
            ],
            ...code,
        );
    },
};

// true when the class gets to the interface without going through a parent class, which has its own impl
function reaches(c: Context, target: string): boolean {
    const seen = new Set<string>();
    const visit = (id: string): boolean => {
        if (id === target) return true;
        if (seen.has(id)) return false;
        seen.add(id);
        return c.parentInterfaces(id).some(visit);
    };
    return c.interfaces.some(visit);
}
