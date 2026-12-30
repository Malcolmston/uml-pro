import { angled, typeWriter } from "../types";
import { has, isStatic, type Access, type Member } from "../uml";
import { block, escaper, file, type Context, type Language } from "./context";

const safe = escaper("alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t char16_t char32_t class co_await co_return co_yield compl concept const consteval constexpr constinit const_cast continue decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq NULL EOF", (n) => `${n}_`);
const HEADERS: [RegExp, string][] = [
    [/std::string/, "string"], [/std::vector/, "vector"], [/std::set/, "set"], [/std::map/, "map"], [/std::optional/, "optional"],
    [/std::any/, "any"], [/std::shared_ptr/, "memory"], [/std::chrono/, "chrono"], [/std::logic_error/, "stdexcept"], [/std::(move|pair)/, "utility"],
];

// enums and records are held by value, other classes through a pointer
const writer = (c: Context) => typeWriter({
    byte: "signed char", short: "short", int: "int", long: "long long", float: "float", double: "double", boolean: "bool", char: "char", void: "void",
    String: "std::string", UUID: "std::string", Object: "std::any", BigDecimal: "long double", BigInteger: "long long",
    Instant: "std::chrono::system_clock::time_point", Duration: "std::chrono::nanoseconds",
    List: (a) => `std::vector<${a}>`, "[]": (a) => `std::vector<${a}>`, Set: (a) => `std::set<${a}>`, Map: (k, v) => `std::map<${k}, ${v}>`,
    Optional: (a) => `std::optional<${a}>`,
}, (name, args) => (c.find(name) && c.find(name)!.kind !== "enum" ? `std::shared_ptr<${name}>` : angled(name, args)));

export const cpp: Language = {
    id: "cpp", label: "C++", aceMode: "c_cpp", extensions: ["hpp", "h", "cpp", "cc", "cxx", "hh"], color: "#0F766E",
    generate(c) {
        const { id, kind } = c;
        const type = writer(c);
        const isStruct = (k?: string) => k === "record" || k === "annotation";
        const params = (list: Member["params"] = []) => list.map((p) => `${type(p.type)} ${safe(p.name)}`).join(", ");
        const methodName = (m: Member) => safe(c.isRelative(m.name) ? `${m.name}_` : m.name);
        const fieldName = (f: Member) => safe(c.fieldName(f));

        const method = (m: Member) => {
            const over = c.overrides(m);
            const isVirtual = !isStatic(m) && !over && (kind === "interface" || c.isAbstract(m) || (c.extended && m.access !== "private"));
            const head = `${isStatic(m) ? "static " : isVirtual ? "virtual " : ""}${type(m.type)} ${methodName(m)}(${params(m.params)})${over ? " override" : ""}`;
            if (c.isAbstract(m)) return [`${head} = 0;`];
            return block(head, type(m.type) === "void" ? [] : ['throw std::logic_error("TODO");']);
        };
        const field = (f: Member) =>
            isStatic(f)
                ? `inline static ${has(f, "final") ? "const " : ""}${type(f.type)} ${fieldName(f)}{};`
                : `${has(f, "final") && !isStruct(kind) ? "const " : ""}${type(f.type)} ${fieldName(f)}${kind === "interface" ? "{}" : ""};`;

        const all = [...c.inherited, ...c.instance];
        const initial = [
            ...(c.superArgs.length ? [`${c.superclass}(${c.superArgs.map((f) => (c.instance.some((o) => o.name === f.name) ? safe(f.name) : `std::move(${safe(f.name)})`)).join(", ")})`] : []),
            ...c.instance.map((f) => `${fieldName(f)}(std::move(${safe(f.name)}))`),
        ];
        const constructor = kind !== "interface" && all.length
            ? [`${all.length === 1 ? "explicit " : ""}${id}(${all.map((f) => `${type(f.type)} ${safe(f.name)}`).join(", ")}) : ${initial.join(", ")} {}`]
            : [];
        const destructor = kind === "interface" || kind === "abstract" || c.extended ? [`virtual ~${id}() = default;`] : [];

        const visible = (a: Access) => (a === "package" ? "public" : a);
        const methods = c.methodsOf(undefined, (m) => (m.params ?? []).map((p) => type(p.type)).join());
        const sections = (["public", "protected", "private"] as const).flatMap((access) => {
            const lines = [
                ...c.fields.filter((f) => visible(kind === "interface" ? "public" : f.access) === access).map(field),
                ...(access === (kind === "abstract" ? "protected" : "public") ? constructor : []),
                ...(access === "public" ? destructor : []),
                ...methods.filter((m) => visible(m.access) === access).flatMap(method),
            ];
            return lines.length ? [`${access}:`, ...lines.map((line) => `    ${line}`)] : [];
        });

        const parents = [...(c.superclass ? [c.superclass] : []), ...c.ownInterfaces].map((p) => `public ${p}`);
        const code = kind === "enum"
            ? [`enum class ${id} { ${c.constants.map(safe).join(", ")} };`]
            : [
                `${isStruct(kind) ? "struct" : "class"} ${id}${parents.length ? ` : ${parents.join(", ")}` : ""} {`,
                ...sections,
                "};",
            ];

        const text = code.join("\n");
        const uses = kind === "enum" ? [] : c.uses;
        const included = uses.filter((n) => n.kind === "enum" || parents.includes(`public ${n.id}`));
        return file(
            ["#pragma once"],
            HEADERS.filter(([pattern]) => pattern.test(text)).map(([, header]) => `#include <${header}>`).sort(),
            included.map((n) => `#include "${n.id}.hpp"`),
            uses.filter((n) => !included.includes(n)).map((n) => `${isStruct(n.kind) ? "struct" : "class"} ${n.id};`),
            code,
        );
    },
};
