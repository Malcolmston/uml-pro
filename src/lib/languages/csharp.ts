import { angled, typeWriter } from "../types";
import { has, isStatic, type Member } from "../uml";
import { block, escaper, file, pascal, spaced, type Language } from "./context";

const type = typeWriter({
    byte: "byte", short: "short", int: "int", long: "long", float: "float", double: "double", boolean: "bool", char: "char", void: "void",
    String: "string", Object: "object", UUID: "Guid", Instant: "DateTime", Duration: "TimeSpan", BigDecimal: "decimal", BigInteger: "System.Numerics.BigInteger",
    List: (a) => `List<${a}>`, Set: (a) => `HashSet<${a}>`, Map: (k, v) => `Dictionary<${k}, ${v}>`, Optional: (a) => (a.endsWith("?") ? a : `${a}?`), "[]": (a) => `${a}[]`,
}, angled);
const safe = escaper("abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while", (n) => `@${n}`);
const access = (m: Member) => (m.access === "package" ? "internal" : m.access);
const params = (list: Member["params"] = []) => list.map((p) => `${type(p.type)} ${safe(p.name)}`).join(", ");

export const csharp: Language = {
    id: "csharp", label: "C#", aceMode: "csharp", extensions: ["cs"], color: "#6D28D9",
    stubs: ["abstract"],
    generate(c) {
        const { id, kind } = c;
        // a method can't have the same name as its class, and a record has some methods of its own
        const methodName = (m: Member) => (c.isRelative(pascal(m.name)) || (kind === "record" && /^(clone|equals)$/i.test(m.name)) ? `${pascal(m.name)}_` : pascal(m.name));
        // interfaces have properties, so the classes that implement them need the same
        const fieldName = (f: Member) => (!isStatic(f) && c.implementsField(f) ? pascal(f.name) : safe(f.name));
        // a namespace can't have the same name as a class
        const namespace = (name: string) => name.split(".").map(pascal).map((part) => (c.find(part) ? `${part}_` : part)).join(".");

        const field = (f: Member) =>
            !isStatic(f) && c.implementsField(f) ? `public ${type(f.type)} ${pascal(f.name)} { get;${has(f, "final") ? "" : " set;"} }`
            : `${access(f)} ${isStatic(f) ? "static " : ""}${has(f, "final") ? "readonly " : ""}${type(f.type)} ${safe(f.name)}${isStatic(f) ? " = default!" : ""};`;
        const method = (m: Member) => {
            const signature = `${type(m.type)} ${methodName(m)}(${params(m.params)})`;
            if (kind === "interface" && c.isAbstract(m)) return [`${signature};`];
            const origin = c.origin(m);
            // code for a method of a parent interface has to say which interface that is
            if (kind === "interface" && origin) return block(`${type(m.type)} ${origin.owner}.${methodName(m)}(${params(m.params)})`, type(m.type) === "void" ? [] : ["throw new NotImplementedException();"]);
            const overrides = c.overrides(m) === "class";
            const modifier =
                isStatic(m) ? "static "
                : m.name === "toString" && !m.params?.length && kind !== "interface" ? "override "
                : overrides ? (c.isAbstract(m) ? "abstract override " : "override ")
                : c.isAbstract(m) ? "abstract "
                : c.extended && kind !== "interface" && m.access !== "private" ? "virtual "
                : "";
            const visible = access(overrides ? { ...m, access: origin!.access } : m); // can't change in a child class
            if (c.isAbstract(m)) return [`${visible} ${modifier}${signature};`];
            return block(`${visible} ${modifier}${signature}`, type(m.type) === "void" ? [] : ["throw new NotImplementedException();"]);
        };

        const parents = [...(kind === "annotation" ? ["Attribute"] : []), ...(c.superclass ? [c.superclass] : []), ...c.interfaces];
        const isRecord = kind === "record";
        const keyword = { class: "class", abstract: "abstract class", interface: "interface", enum: "enum", record: "record", annotation: "class" }[kind];
        const header = [
            `public ${keyword} ${id}`,
            isRecord ? `(${c.instance.map((f) => `${type(f.type)} ${fieldName(f)}`).join(", ")})` : "",
            parents.length && kind !== "enum" ? ` : ${parents.join(", ")}` : "",
        ].join("");

        const constructor = (kind === "class" || kind === "abstract" || kind === "annotation") && (c.instance.length || c.inherited.length)
            ? block(
                `${kind === "abstract" ? "protected" : "public"} ${id}(${[...c.inherited, ...c.instance].map((f) => `${type(f.type)} ${safe(f.name)}`).join(", ")})${
                    c.superArgs.length ? ` : base(${c.superArgs.map((f) => safe(f.name)).join(", ")})` : ""}`,
                c.instance.map((f) => `this.${fieldName(f)} = ${safe(f.name)};`),
            )
            : [];
        const body = kind === "enum"
            ? c.constants.map((v) => `${pascal(v)},`)
            : spaced([
                kind === "interface"
                    ? c.instance.map((f) => `${type(f.type)} ${pascal(f.name)} { get; }`)
                    : (isRecord ? c.statics : c.fields).map(field),
                constructor,
                ...c.methodsOf(undefined, (m) => (m.params ?? []).map((p) => type(p.type).replaceAll("?", "")).join()).map(method),
            ]);
        const namespaces = [...new Set(c.uses.map((n) => n.package).filter((p) => p && p !== c.package))].map((p) => `using ${namespace(p!)};`);
        const text = body.join("\n");
        const system = [
            ...(/\b(Guid|DateTime|TimeSpan|NotImplementedException)\b/.test(text + header) || kind === "annotation" ? ["using System;"] : []),
            ...(/\b(List|HashSet|Dictionary)</.test(text + header) ? ["using System.Collections.Generic;"] : []),
        ];
        return file(
            // inside the namespace the diagram's own classes win over System's
            c.package ? system : [...system, ...namespaces.sort()],
            c.package ? [`namespace ${namespace(c.package)};`] : [],
            c.package ? namespaces.sort() : [],
            block(header, body, "\n{"),
        );
    },
};
