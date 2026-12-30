import { typeWriter } from "../types";
import { has, isStatic, type Member } from "../uml";
import { block, escaper, file, pascal, spaced, unmark, zero, type Language } from "./context";

const names = {
    byte: "int", short: "int", int: "int", long: "int", BigInteger: "int", float: "float", double: "float", BigDecimal: "float",
    boolean: "bool", char: "string", String: "string", UUID: "string", void: "void", Object: "mixed",
    Instant: "\\DateTimeImmutable", Duration: "\\DateInterval", List: () => "array", "[]": () => "array", Set: () => "array", Map: () => "array",
    Optional: (a: string) => (a === "mixed" || a.startsWith("?") ? a : `?${a}`),
};
// names that a class can't have, in any mix of capitals
const RESERVED = new Set("abstract and array as bool break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends false final finally float fn for foreach function global goto if implements include instanceof insteadof int interface isset iterable list match mixed namespace never new null object or parent print private protected public readonly require return self static string switch throw trait true try unset use var void while xor yield".split(" "));
const className = (id: string) => (RESERVED.has(unmark(id).toLowerCase()) ? `${unmark(id)}_` : id);
const safe = escaper("this", (n) => `${n}_`);
const type = typeWriter(names, className);
// PHP arrays don't say what is in them, so a comment does
const detailed = typeWriter({
    ...names, List: (a) => `list<${a}>`, "[]": (a) => `list<${a}>`, Set: (a) => `array<${a}>`, Map: (k, v) => `array<${k}, ${v}>`, Optional: (a) => `${a}|null`,
}, className);
const empty = zero({ number: "0", boolean: "false", string: "''", list: "[]", set: "[]", map: "[]", other: "null" });
const access = (m: Member) => (m.access === "package" ? "public" : m.access);
const params = (list: { name: string; type?: string }[] = []) => list.map((p) => `${type(p.type)} $${safe(p.name)}`).join(", ");
const namespace = (name: string) => name.split(".").map(pascal).join("\\");

export const php: Language = {
    id: "php", label: "PHP", aceMode: "php", extensions: ["php"], color: "#4F46E5", stubs: ["default"],
    fileName: className,
    generate(c) {
        const { id, kind } = c;
        const isRecord = kind === "record" || kind === "annotation";

        const docs = (list: { name: string; type?: string }[], returns?: string) => {
            const lines = [
                ...list.filter((p) => type(p.type).includes("array")).map((p) => ` * @param ${detailed(p.type)} $${p.name}`),
                ...(returns && type(returns).includes("array") ? [` * @return ${detailed(returns)}`] : []),
            ];
            return lines.length ? ["/**", ...lines, " */"] : [];
        };
        const method = (m: Member) => {
            const abstract = c.isAbstract(m) && c.overrides(m) !== "class"; // PHP doesn't let a method become abstract again
            const head = `${kind !== "interface" && abstract ? "abstract " : ""}${access(m)} ${isStatic(m) ? "static " : ""}function ${kind === "enum" && /^(cases|from|tryfrom)$/i.test(m.name) ? `${m.name}_` : m.name}(${params(m.params)}): ${type(m.type)}`;
            const bodiless = abstract || kind === "interface";
            return [
                ...docs(m.params ?? [], m.type),
                ...(bodiless ? [`${head};`] : block(head, type(m.type) === "void" ? [] : ["throw new \\LogicException('TODO');"], "\n{")),
            ];
        };
        const statics = c.statics.filter((f) => !c.inheritsField(f)).map((f) => {
            const written = type(f.type);
            const nullable = empty(f.type) === "null" && written !== "mixed" && !written.startsWith("?") ? `?${written}` : written;
            return `${access(f)} static ${nullable} $${f.name} = ${empty(f.type)};`;
        });
        const all = [...c.inherited, ...c.instance];
        const constructor = kind === "interface" || kind === "enum" || !c.instance.length ? [] : [
            ...docs(all),
            `public function __construct(`,
            ...c.inherited.map((f) => `    ${type(f.type)} $${safe(f.name)},`),
            ...c.instance.map((f) => `    ${c.inheritsField(f) ? "" : `${access(f)} ${isRecord || has(f, "final") ? "readonly " : ""}`}${type(f.type)} $${safe(f.name)},`),
            ...(c.superArgs.length ? [") {", `    parent::__construct(${c.superArgs.map((f) => `$${safe(f.name)}`).join(", ")});`, "}"] : [") {}"]),
        ];

        const keyword = { class: "class", abstract: "abstract class", interface: "interface", enum: "enum", record: "final class", annotation: "final class" }[kind];
        const header = [
            `${keyword} ${className(id)}${kind === "enum" ? ": string" : ""}`,
            c.superclass ? ` extends ${className(c.superclass)}` : "",
            c.interfaces.length ? ` ${kind === "interface" ? "extends" : "implements"} ${c.interfaces.map(className).join(", ")}` : "",
        ].join("");
        const uses = c.uses.filter((n) => (n.package ?? "") !== (c.package ?? "")).map((n) => `use ${n.package ? `${namespace(n.package)}\\` : ""}${className(n.id)};`);
        return file(
            ["<?php"],
            ["declare(strict_types=1);"],
            c.package ? [`namespace ${namespace(c.package)};`] : [],
            c.package || uses.some((u) => u.includes("\\")) ? uses : [],
            [
                ...(kind === "annotation" ? ["#[\\Attribute]"] : []),
                ...block(header, spaced([
                    c.constants.map((v) => `case ${v.toLowerCase() === "class" ? "Class_" : pascal(v)} = '${v}';`),
                    kind === "enum" || kind === "interface" ? [] : statics,
                    constructor,
                    ...c.methodsOf().filter((m) => kind !== "interface" || (!isStatic(m) && m.access !== "private")).map(method),
                ]), "\n{"),
            ],
        );
    },
};
