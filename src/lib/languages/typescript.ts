import { angled, typeWriter } from "../types";
import { has, isStatic, type Member } from "../uml";
import { block, escaper, file, isPlain, pascal, qualifier, renamer, spaced, zero, type Context, type Language } from "./context";

const plainType = typeWriter({
    byte: "number", short: "number", int: "number", long: "number", float: "number", double: "number", BigDecimal: "number", BigInteger: "bigint",
    boolean: "boolean", char: "string", String: "string", UUID: "string", void: "void", Object: "unknown", Instant: "Date", Duration: "number",
    List: (a) => (a.includes("|") ? `(${a})[]` : `${a}[]`), "[]": (a) => (a.includes("|") ? `(${a})[]` : `${a}[]`),
    Set: (a) => `Set<${a}>`, Map: (k, v) => `Map<${k}, ${v}>`, Optional: (a) => `${a} | null`,
}, angled);
const empty = zero({ number: "0", boolean: "false", string: '""', list: "[]", set: "new Set()", map: "new Map()", optional: "null", other: "undefined!" });
const emptyJs = zero({ number: "0", boolean: "false", string: '""', list: "[]", set: "new Set()", map: "new Map()", other: "null" });
const safe = escaper("arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield", (n) => `${n}_`);
const quoted = (name: string) => (isPlain(name) ? name : JSON.stringify(name));

function generate(c: Context, typed: boolean): string {
    const { id, kind } = c;
    const global = qualifier(c, { Set: "globalThis.Set", Map: "globalThis.Map", Date: "globalThis.Date", Error: "globalThis.Error" });
    const type = (text?: string) => global(plainType(text));
    const t = (text?: string) => (typed ? `: ${type(text)}` : "");
    const access = (m: Member) => (!typed || m.access === "public" || m.access === "package" ? "" : `${m.access} `);
    const params = (list: Member["params"] = []) => list.map((p) => `${safe(p.name)}${t(p.type)}`).join(", ");
    // a class can't use a name that is private in its parent
    const own = (m: Member, name = m.name) => name + "_".repeat(!typed ? 0 : c.ancestors.filter((a) =>
        a.kind !== "interface" && (m.params ? a.methods : a.fields)?.some((o) => o.access === "private" && o.name === m.name && isStatic(o) === isStatic(m))).length);
    const methods = c.methodsOf().map((m) => ({ ...m, name: quoted(own(m)) }));
    const fieldName = (f: Member) => own(f, typed ? safe(c.fieldName(f)) : c.fieldName(f));
    const isRecord = kind === "record" || kind === "annotation";

    // a parent has to exist when the file runs; anything else is only needed for its type
    const parents = typed ? [c.superclass] : [c.superclass, ...(kind === "interface" ? c.interfaces.slice(0, 1) : [])];
    const imports = c.uses
        .filter((n) => typed || parents.includes(n.id))
        .map((n) => `import ${typed && n.id !== c.superclass ? "type " : ""}{ ${n.id} } from "./${n.id}${typed ? "" : ".js"}";`);

    if (kind === "enum") {
        const entries = c.constants.map((name) => (typed ? `${pascal(name)} = "${name}",` : `${pascal(name)}: "${name}",`));
        return file(typed ? block(`export enum ${id}`, entries) : block(`export const ${id} = Object.freeze`, entries, "({", "});"));
    }
    if (typed && kind === "interface") {
        const parentList = c.interfaces.length ? ` extends ${c.interfaces.join(", ")}` : "";
        return file(imports, block(`export interface ${id}${parentList}`, [
            ...c.instance.map((f) => `${has(f, "final") ? "readonly " : ""}${quoted(fieldName(f))}: ${type(f.type)};`),
            ...methods.filter((m) => !isStatic(m) && m.access !== "private").map((m) => `${m.name}(${params(m.params)}): ${type(m.type)};`),
        ]));
    }

    const method = (m: Member) => {
        const mods = `${access(m)}${isStatic(m) ? "static " : ""}`;
        if (typed && c.isAbstract(m)) return [`${mods}abstract ${m.name}(${params(m.params)})${t(m.type)};`];
        const isVoid = type(m.type) === "void" && !c.isAbstract(m);
        return block(`${mods}${m.name}(${params(m.params)})${t(m.type)}`, isVoid ? [] : [`throw new ${global("Error")}("TODO");`]);
    };
    const mutable = (f: Member) => (isRecord || has(f, "final") ? "readonly " : "");
    const all = [...c.inherited, ...c.instance];
    const rename = renamer(all.map((f) => (typed && c.instance.includes(f) && isPlain(f.name) ? fieldName(f) : f.name)));
    const argument = (name: string) => safe(rename(name));
    // an argument can't be a field too when its name needs quotes
    const odd = typed ? c.instance.filter((f) => !isPlain(f.name) && !c.inheritsField(f)) : [];
    const constructor = kind === "interface" || !c.instance.length ? [] : block(
        `constructor(${typed
            ? [...c.inherited.map((f) => `${argument(f.name)}${t(f.type)}`), ...c.instance.map((f) => `${c.inheritsField(f) || odd.includes(f) ? "" : `${access(f) || (mutable(f) ? "" : "public ")}${mutable(f)}`}${argument(isPlain(f.name) ? fieldName(f) : f.name)}${t(f.type)}`)].join(", ")
            : all.map((f) => argument(f.name)).join(", ")})`,
        [
            ...(c.superclass ? [`super(${c.superArgs.map((f) => argument(typed && isPlain(f.name) && c.instance.some((o) => o.name === f.name) ? fieldName(f) : f.name)).join(", ")});`] : []),
            ...(typed ? odd : c.instance).map((f) => `this${isPlain(f.name) ? `.${fieldName(f)}` : `[${quoted(fieldName(f))}]`} = ${argument(f.name)};`),
        ],
    );

    const extended = typed ? c.superclass : parents.find(Boolean);
    const notes = typed ? [] : c.interfaces.filter((name) => name !== extended).map((name) => ` * @implements {${name}}`);
    const header = [
        `export ${typed && kind === "abstract" ? "abstract " : ""}class ${id}`,
        extended ? ` extends ${extended}` : "",
        typed && c.interfaces.length ? ` implements ${c.interfaces.join(", ")}` : "",
    ].join("");
    const body = spaced([
        c.statics.filter((f) => !c.inheritsField(f)).map((f) => `${access(f)}static ${typed ? mutable(f) : ""}${quoted(fieldName(f))}${t(f.type)} = ${global((typed ? empty : emptyJs)(f.type))};`),
        odd.map((f) => `${access(f)}${mutable(f)}${quoted(fieldName(f))}${t(f.type)};`),
        constructor,
        ...methods.map(method),
    ]);
    return file(imports, [...(notes.length ? ["/**", ...notes, " */"] : []), ...block(header, body)]);
}

export const typescript: Language = {
    id: "typescript", label: "TypeScript", aceMode: "typescript", extensions: ["ts", "tsx", "mts"], color: "#1D4ED8", stubs: ["default", "abstract"], keeps: () => true,
    generate: (c) => generate(c, true),
};

export const javascript: Language = {
    id: "javascript", label: "JavaScript", aceMode: "javascript", extensions: ["js", "jsx", "mjs"], color: "#A16207", keeps: () => true,
    generate: (c) => generate(c, false),
};
