import { angled, typeWriter } from "../types";
import { isStatic, type Member } from "../uml";
import { block, escaper, file, snake, spaced, zero, type Language } from "./context";

const plainType = typeWriter({
    byte: "int", short: "int", int: "int", long: "int", BigInteger: "int", float: "float", double: "float", BigDecimal: "Decimal",
    boolean: "bool", char: "str", String: "str", void: "None", Object: "object", UUID: "UUID", Instant: "datetime", Duration: "timedelta",
    List: (a) => `list[${a}]`, "[]": (a) => `list[${a}]`, Set: (a) => `set[${a}]`, Map: (k, v) => `dict[${k}, ${v}]`, Optional: (a) => `${a} | None`,
}, (name, args) => angled(name, args).replace("<", "[").replace(/>$/, "]"));
const empty = zero({ number: "0", boolean: "False", string: '""', list: "[]", set: "set()", map: "{}", optional: "None", other: "None  # type: ignore[assignment]" });
const safe = escaper("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return self try while with yield", (n) => `${n}_`);
// a file with one of these names would replace a module that Python itself needs
const moduleName = escaper("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield abc ast builtins calendar code codecs collections contextlib copy dataclasses datetime decimal dis email enum functools glob inspect io json keyword locale logging math number numbers opcode operator os parser platform queue random re select selectors signal site socket stat string struct subprocess symbol sys tempfile test textwrap thread threading time token tokenize traceback types typing uuid warnings weakref", (n) => `${n}_`);
const fileName = (id: string) => moduleName(snake(id));
const STANDARD: [string, string][] = [["UUID", "uuid"], ["datetime", "datetime"], ["timedelta", "datetime"], ["Decimal", "decimal"]];

const name = (m: Member) => safe(`${m.access === "private" || m.access === "protected" ? "_" : ""}${snake(m.name)}`);
const plain = (f: Member) => safe(snake(f.name));
const block_ = (head: string, body: string[]) => block(head, body.length ? body : ["pass"], ":", "").slice(0, -1);

export const python: Language = {
    id: "python", label: "Python", aceMode: "python", extensions: ["py"], color: "#0369A1",
    fileName,
    generate(c) {
        const { id, kind } = c;
        const isRecord = kind === "record" || kind === "annotation";
        const fieldName = (f: Member, open = isRecord || kind === "interface") => ({ ...f, name: c.fieldName(open ? { ...f, access: "public" } : f, name) });
        const constant = (f: Member) => (/^[A-Z0-9_]+$/.test(f.name) ? c.fieldName(f) : name(fieldName(f)));
        // next to a method or an argument called "list", list[int] would mean that one
        const members = new Set([...[...c.fields, ...c.methods].map(name), ...[...c.inherited, ...c.instance].map(plain)]);
        const type = (text?: string) => plainType(text).replace(/\b(int|float|bool|str|object|list|set|dict)\b/g, (word) => (members.has(word) ? `builtins.${word}` : word));
        const isAbstract = kind === "abstract" || kind === "interface";

        const method = (m: Member) => {
            const list = (m.params ?? []).map((p) => `${safe(snake(p.name))}: ${type(p.type)}`);
            const args = isStatic(m) ? list : ["self", ...list];
            const abstract = c.isAbstract(m);
            const body = abstract ? ["..."] : type(m.type) === "None" ? ["pass"] : ["raise NotImplementedError"];
            return [
                ...(isStatic(m) ? ["@staticmethod"] : abstract ? ["@abstractmethod"] : []),
                ...block_(`def ${name(m)}${kind === "enum" && /^(name|value)$/.test(name(m)) ? "_" : ""}(${args.join(", ")}) -> ${type(m.type)}`, body),
            ];
        };
        const init = isRecord || kind === "interface" || kind === "enum" || !c.instance.length ? [] : block_(
            `def __init__(self, ${[...c.inherited, ...c.instance].map((f) => `${plain(f)}: ${type(f.type)}`).join(", ")}) -> None`,
            [
                ...(c.superclass ? [`super().__init__(${c.superArgs.map(plain).join(", ")})`] : []),
                ...c.instance.map((f) => `self.${name(fieldName(f))}: ${type(f.type)} = ${plain(f)}`),
            ],
        );

        const bases = [...(c.superclass ? [c.superclass] : []), ...(kind === "enum" ? [] : c.ownInterfaces)]; // an enum can't have an abstract parent
        if (kind === "enum") bases.push("Enum");
        const parentIsAbstract = bases.some((b) => ["interface", "abstract"].includes(c.find(b)?.kind ?? ""));
        if (isAbstract && !parentIsAbstract) bases.push("ABC");

        const body = spaced([
            c.constants.map((v) => `${safe(v)} = "${v}"`),
            c.statics.map((f) => (kind === "enum" ? `${constant(f)} = nonmember(${empty(f.type).split("  #")[0]})` : `${constant(f)}: ClassVar[${type(f.type)}] = ${empty(f.type)}`)),
            isRecord || kind === "interface" ? c.instance.map((f) => `${plain(fieldName(f))}: ${type(f.type)}`) : [],
            init,
            ...c.methodsOf().map(method),
        ]);
        const code = [
            ...(isRecord ? ["@dataclass(frozen=True)"] : []),
            ...block_(`class ${id}${bases.length ? `(${bases.join(", ")})` : ""}`, body),
        ];

        const text = code.join("\n");
        const standard = new Map<string, string[]>();
        const need = (module: string, item: string) => standard.set(module, [...(standard.get(module) ?? []), item]);
        if (bases.includes("ABC")) need("abc", "ABC");
        if (text.includes("@abstractmethod")) need("abc", "abstractmethod");
        if (isRecord) need("dataclasses", "dataclass");
        for (const [item, module] of STANDARD) if (new RegExp(`\\b${item}\\b`).test(text) && item !== id && !c.uses.some((n) => n.id === item)) need(module, item);
        if (kind === "enum") need("enum", "Enum");
        if (text.includes("nonmember(")) need("enum", "nonmember");
        // a parent is needed when the file runs; other classes only for their types, which avoids import loops
        const typeOnly = c.uses.filter((n) => !bases.includes(n.id));
        const typing = [...(typeOnly.length ? ["TYPE_CHECKING"] : []), ...(text.includes("ClassVar[") ? ["ClassVar"] : [])];
        if (typing.length) standard.set("typing", typing);

        const importOf = (n: { id: string }) => `from ${fileName(n.id)} import ${n.id}`;
        return file(
            ["from __future__ import annotations"],
            text.includes("builtins.") ? ["import builtins"] : [],
            [...standard].sort(([a], [b]) => a.localeCompare(b)).map(([module, items]) => `from ${module} import ${items.join(", ")}`),
            c.uses.filter((n) => bases.includes(n.id)).map(importOf),
            typeOnly.length ? block_("if TYPE_CHECKING", typeOnly.map(importOf)) : [],
            ["", ...code],
        );
    },
};
