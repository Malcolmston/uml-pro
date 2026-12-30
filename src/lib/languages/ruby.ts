import { has, isStatic, type Member } from "../uml";
import { escaper, file, snake, spaced, zero, type Language } from "./context";

const empty = zero({ number: "0", boolean: "false", string: '""', list: "[]", set: "Set.new", map: "{}", other: "nil" });
const safe = escaper("break class module def end if unless in then self super nil true false return yield begin rescue ensure alias and or not next redo retry case when while until do else elsif for undef __method__ BEGIN END", (n) => `${n}_`);
// changing one of Ruby's own classes would break other code
const className = escaper("Array BasicObject Binding Class Comparable Complex Data Dir Encoding Enumerable Enumerator Errno Exception Fiber File Float GC Hash IO Integer Kernel Marshal MatchData Math Method Module Monitor Mutex Object ObjectSpace Proc Process Queue Random Range Rational Regexp Set Signal SizedQueue StandardError String Struct Symbol Thread Time Warning", (n) => `${n}_`);
const name = (m: { name: string }) => safe(snake(m.name));
const ends = (head: string, body: string[]) => [head, ...body.map((l) => l && `  ${l}`), "end"];

export const ruby: Language = {
    id: "ruby", label: "Ruby", aceMode: "ruby", extensions: ["rb"], color: "#BE123C",
    fileName: snake,
    keeps: (m) => !!m.params && /^[a-z_]\w*[?!=]$/i.test(m.name),
    generate(c) {
        const { kind } = c;
        const id = className(c.id);
        const isRecord = (kind === "record" || kind === "annotation") && c.instance.length > 0;
        const methods = c.methodsOf();

        const method = (m: Member) => {
            const params = (m.params ?? []).map(name).join(", ");
            const isVoid = !m.type || m.type === "void";
            const body = c.isAbstract(m) || !isVoid ? [`raise NotImplementedError${c.isAbstract(m) ? "" : ', "TODO"'}`] : [];
            return ends(`def ${isStatic(m) ? "self." : ""}${name(m)}${params ? `(${params})` : ""}`, body);
        };
        const all = [...c.inherited, ...c.instance];
        const initialize = isRecord || kind === "interface" || kind === "enum" || !c.instance.length ? [] : ends(
            `def initialize(${all.map(name).join(", ")})`,
            [
                ...(c.superclass ? [`super(${c.superArgs.map(name).join(", ")})`] : []),
                ...c.instance.map((f) => `@${snake(f.name)} = ${name(f)}`),
            ],
        );
        const visible = isRecord || kind === "interface" || kind === "enum" ? [] : c.instance.filter((f) => f.access !== "private" && !methods.some((m) => !isStatic(m) && name(m) === name(f)));
        const attributes = visible.map((f) => `${has(f, "final") ? "attr_reader" : "attr_accessor"} :${snake(f.name)}`);
        const shared = c.statics.filter((f) => !has(f, "final"));
        const hidden = (access: string) => {
            const list = methods.filter((m) => m.access === access && !isStatic(m));
            return list.length ? [[access], ...list.map(method)] : [];
        };

        const body = spaced([
            c.interfaces.map((i) => `include ${className(i)}`),
            c.constants.map((v) => `${safe(v)} = :${v.toLowerCase()}`),
            c.statics.filter((f) => has(f, "final")).map((f) => `${snake(f.name).toUpperCase()} = ${empty(f.type)}`),
            shared.length ? [...shared.map((f) => `@${snake(f.name)} = ${empty(f.type)}`), "", ...ends("class << self", [`attr_accessor ${shared.map((f) => `:${snake(f.name)}`).join(", ")}`])] : [],
            attributes,
            initialize,
            ...methods.filter((m) => m.access === "public" || m.access === "package" || isStatic(m)).map(method),
            ...hidden("protected"),
            ...hidden("private"),
        ]);
        const isModule = kind === "interface" || kind === "enum";
        const code = isRecord
            ? body.length
                ? [`${id} = Data.define(${c.instance.map((f) => `:${snake(f.name)}`).join(", ")}) do`, ...body.map((l) => l && `  ${l}`), "end"]
                : [`${id} = Data.define(${c.instance.map((f) => `:${snake(f.name)}`).join(", ")})`]
            : ends(`${isModule ? "module" : "class"} ${id}${c.superclass ? ` < ${className(c.superclass)}` : ""}`, body);

        const needed = c.uses.filter((n) => n.id === c.superclass || c.interfaces.includes(n.id));
        return file(
            ["# frozen_string_literal: true"],
            [...(code.join("\n").includes("Set.new") ? ['require "set"'] : []), ...needed.map((n) => `require_relative "${snake(n.id)}"`)],
            code,
        );
    },
};
