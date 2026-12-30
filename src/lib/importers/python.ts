import type { Node } from "web-tree-sitter";
import { parseType, typeText, type TypeRef } from "../types";
import { all, baseName, directlyIn, found, kids, member, named, nameOf, part, typeOfValue, written, type Importer } from "./syntax";

const ENUMS = ["Enum", "StrEnum", "IntEnum", "Flag", "IntFlag", "TextChoices", "IntegerChoices"];
const SKIP = ["ABC", "object", "Protocol", "Generic", "NamedTuple", ...ENUMS];
const COLLECTIONS: Record<string, string> = {
    Dict: "Map", Mapping: "Map", MutableMapping: "Map", DefaultDict: "Map", defaultdict: "Map", OrderedDict: "Map",
    FrozenSet: "Set", frozenset: "Set", AbstractSet: "Set", MutableSet: "Set", Iterable: "List", MutableSequence: "List", Deque: "List", deque: "List",
    type: "Class", Type: "Class", Callable: "Object",
};
// the names from Python's typing module, as the diagram's own
function tidy({ name, args }: TypeRef): TypeRef {
    const inner = args.map(tidy);
    const first = inner[0] ?? { name: "Object", args: [] };
    if (["Annotated", "Required", "NotRequired", "ReadOnly"].includes(name)) return first;
    if (name === "bytes") return { name: "[]", args: [{ name: "byte", args: [] }] };
    if (name === "Literal") return { name: /^\d/.test(first.name) ? "int" : /^(True|False)$/.test(first.name) ? "boolean" : "String", args: [] };
    if (name === "Union") {
        const real = inner.filter((a) => a.name !== "void");
        if (real.length !== 1) return { name: "Object", args: [] };
        return real.length < inner.length ? { name: "Optional", args: real } : real[0]!;
    }
    // tuple[int, ...] is a list of any length
    if (/^[Tt]uple$/.test(name)) return inner.length === 2 && !inner[1]!.name ? { name: "List", args: [first] } : { name: "Object", args: [] };
    return { name: COLLECTIONS[name] ?? name, args: name === "Callable" ? [] : inner };
}
const python = (n?: Node, fallback = "Object") => (n ? typeText(tidy(parseType(written(n)!.replace(/\bfloat\b/g, "double")))) : fallback);
// a leading underscore is how Python says "private"
const access = (name: string) => (/^_(?!_.*__$)/.test(name) ? "private" as const : "public" as const);
const plain = (name: string) => (/^__.*__$/.test(name) ? name : name.replace(/^_+/, ""));

// the names on the left of "a = 1" or "a, b = 1, 2"
const namesIn = (a: Node) => (part(a, "left")?.type === "pattern_list" ? named(part(a, "left")) : [part(a, "left")!]);

const paramsOf = (fn: Node) =>
    named(part(fn, "parameters")).flatMap((p) => {
        const name = p.text.match(/^\**(\w+)/)?.[1];
        return name && name !== "self" && name !== "cls" ? { name, type: python(part(p, "type"), typeOfValue(part(p, "value"))) } : [];
    });

export const pythonImporter: Importer = (root) =>
    all(root, "class_definition").map((n) => {
        const decorators = (d: Node) => (d.parent?.type === "decorated_definition" ? kids(d.parent, "decorator").map((x) => x.text.slice(1)) : []);
        const parents = named(part(n, "superclasses")).filter((p) => p.type !== "keyword_argument").map((p) => baseName(p.text.replace(/\[.*$/s, "")));
        const body = part(n, "body");
        const written = named(body).flatMap((c) => (c.type === "decorated_definition" ? part(c, "definition") ?? [] : c)).filter((c) => c.type === "function_definition");
        // overloads only matter when there is nothing else, as in a .pyi file
        const isOverload = (f: Node) => decorators(f).some((d) => /(^|\.)overload$/.test(d));
        const functions = written.filter((f) => !isOverload(f) || !written.some((other) => nameOf(other) === nameOf(f) && !isOverload(other)));
        const assignments = kids(body, "expression_statement").flatMap((s) => kids(s, "assignment"));
        const isEnum = parents.some((p) => ENUMS.includes(p));
        const isRecord = decorators(n).some((d) => d.startsWith("dataclass")) || parents.includes("NamedTuple");

        const fields = isEnum ? [] : assignments.flatMap((a) => namesIn(a).filter((x) => x.type === "identifier" && !/^__.*__$/.test(x.text)).map((x) => {
            const name = x.text;
            const type = part(a, "type")?.text;
            const isStatic = !!type?.startsWith("ClassVar") || (!type && !!part(a, "right"));
            const isFinal = (isRecord && !isStatic) || /^[A-Z0-9_]+$/.test(name) || !!type?.startsWith("Final");
            return member(plain(name), access(name), [...(isStatic ? ["static" as const] : []), ...(isFinal ? ["final" as const] : [])], python(part(a, "type"), typeOfValue(part(a, "right"))));
        }));
        const init = functions.find((f) => nameOf(f) === "__init__");
        if (init) {
            const params = new Map(paramsOf(init).map((p) => [p.name, p.type]));
            for (const a of all(init, "assignment").filter((x) => directlyIn(x, init, "function_definition", "class_definition"))) {
                for (const target of namesIn(a)) {
                    const name = target.text.match(/^self\.(\w+)$/)?.[1];
                    if (!name || fields.some((f) => f.name === plain(name))) continue;
                    const right = part(a, "right");
                    fields.push(member(plain(name), access(name), [], python(part(a, "type"), params.get(right?.text ?? "") ?? typeOfValue(right))));
                }
            }
        }
        const methods = functions.flatMap((f) => {
            const name = nameOf(f);
            const marks = decorators(f);
            if (/^__.*__$/.test(name) || marks.some((d) => /^\w+\.(setter|deleter|getter)$/.test(d))) return [];
            const type = python(part(f, "return_type"), "Object");
            if (marks.some((d) => /(^|[._])property\b/.test(d))) {
                const canSet = functions.some((other) => decorators(other).includes(`${name}.setter`));
                if (!fields.some((x) => x.name === plain(name))) fields.push(member(plain(name), access(name), canSet ? [] : ["final"], type));
                return [];
            }
            return member(plain(name), access(name), [
                ...(marks.some((d) => d === "staticmethod" || d === "classmethod") ? ["static" as const] : []),
                ...(marks.some((d) => d.endsWith("abstractmethod")) ? ["abstract" as const] : []),
            ], type, paramsOf(f));
        });
        const abstract = methods.filter((m) => m.mods?.includes("abstract")).length;
        const isInterface = parents.includes("Protocol") || (abstract > 0 && abstract === methods.length && !init && !isRecord);

        return found(nameOf(n), isEnum ? "enum" : isInterface ? "interface" : abstract || parents.includes("ABC") ? "abstract" : isRecord ? "record" : "class", {
            constants: isEnum ? assignments.filter((a) => part(a, "right")).map((a) => part(a, "left")!.text).filter((name) => /^[A-Za-z]\w*$/.test(name)) : [],
            fields,
            methods: isInterface ? methods.map((m) => ({ ...m, mods: undefined })) : methods,
            parents: parents.filter((p) => !SKIP.includes(p)).map((name) => ({ name })),
        });
    });
