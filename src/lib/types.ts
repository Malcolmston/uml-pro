// Types are stored the way Java writes them. This reads types from any of the languages and writes them for any other.
export type TypeRef = { name: string; args: TypeRef[] }; // an array is named "[]"

export const PRIMITIVES = ["byte", "short", "int", "long", "float", "double", "boolean", "char"];

const BOXED: Record<string, string> = {
    byte: "Byte", short: "Short", int: "Integer", long: "Long", float: "Float", double: "Double",
    boolean: "Boolean", char: "Character", void: "Void",
};
const UNBOXED = Object.fromEntries(Object.entries(BOXED).map(([a, b]) => [b, a]));

export const JDK_PACKAGES: Record<string, string[]> = {
    "java.io": ["Reader"],
    "java.math": ["BigInteger", "BigDecimal"],
    "java.nio.file": ["Path"],
    "java.time": ["LocalDate", "LocalDateTime", "Instant", "Duration"],
    "java.util": [
        "UUID", "List", "ArrayList", "LinkedList", "Set", "HashSet", "TreeSet", "Map", "HashMap", "TreeMap",
        "Queue", "Deque", "Iterator", "Collection", "Optional",
    ],
    "java.util.stream": ["Stream"],
    "javax.script": ["CompiledScript"],
};
export const JDK_TYPES = [
    ...Object.values(BOXED), ...Object.values(JDK_PACKAGES).flat(),
    "String", "StringBuilder", "Object", "Exception", "RuntimeException", "Thread", "Runnable", "Class",
];

const ALIASES: Record<string, string> = {
    Int: "int", integer: "int", i32: "int", u32: "int", int32: "int", uint: "int", uint32: "int", int32_t: "int", usize: "int", isize: "int", size_t: "int",
    i64: "long", u64: "long", int64: "long", uint64: "long", int64_t: "long", Int64: "long", ulong: "long",
    i16: "short", int16: "short", int16_t: "short", Int16: "short", i8: "byte", u8: "byte", int8: "byte", int8_t: "byte", uint8: "byte", UInt8: "byte", Int8: "byte", sbyte: "byte",
    f32: "float", float32: "float", f64: "double", float64: "double", number: "double",
    bool: "boolean", Bool: "boolean", rune: "char", Char: "char",
    Unit: "void", None: "void", undefined: "void", null: "void", Void: "void",
    string: "String", str: "String", any: "Object", unknown: "Object", object: "Object", Any: "Object", AnyObject: "Object", mixed: "Object",
    list: "List", vector: "List", Vec: "List", IList: "List", IEnumerable: "List", MutableList: "List", Sequence: "List", ReadonlyArray: "List",
    set: "Set", unordered_set: "Set", ISet: "Set", MutableSet: "Set", BTreeSet: "Set",
    dict: "Map", map: "Map", unordered_map: "Map", Dictionary: "Map", IDictionary: "Map", Record: "Map", MutableMap: "Map", BTreeMap: "Map",
    HashSet: "Set", HashMap: "Map", Option: "Optional", optional: "Optional", Nullable: "Optional",
    Guid: "UUID", Decimal: "BigDecimal", decimal: "BigDecimal", bigint: "BigInteger",
    Date: "Instant", DateTime: "Instant", datetime: "Instant", time_point: "Instant", SystemTime: "Instant",
    DateTimeImmutable: "Instant", TimeSpan: "Duration", timedelta: "Duration", TimeInterval: "Duration", DateInterval: "Duration",
};
// Java's own HashMap and HashSet stay as they are when written in Java
const KEEP = ["HashSet", "HashMap", "Void"];
// without <...> these are more likely a class of someone's own, such as Go's functional Option
const NEED_ARGS = ["Option", "Nullable", "Record"];
// wrappers that say how a value is held, not what it is
const WRAPPERS = ["shared_ptr", "unique_ptr", "weak_ptr", "Box", "Rc", "Arc", "RefCell", "Readonly", "ClassVar", "Final"];

const ref = (name: string, ...args: TypeRef[]): TypeRef => ({ name, args });
const OBJECT = ref("Object");

export function parseType(source = "void", jvm = true): TypeRef {
    const s = source.replace(/\b(const|dyn|mut|readonly|unsigned|final|std::chrono::|impl)\b\s*/g, "").trim();
    let at = 0;
    const space = () => { while (/\s/.test(s[at] ?? "")) at++; };
    const eat = (token: string) => {
        space();
        if (!s.startsWith(token, at)) return false;
        at += token.length;
        return true;
    };

    const list = (close: string): TypeRef[] => {
        const items: TypeRef[] = [];
        while (at < s.length && !eat(close)) {
            items.push(union());
            if (!eat(",")) { eat(close); break; }
        }
        return items;
    };

    const single = (): TypeRef => {
        space();
        while (/[&*]/.test(s[at] ?? "")) { at++; space(); }
        if (s[at] === "'" || s[at] === '"') { // a Rust lifetime, a quoted Python type or a TypeScript literal
            const quote = s[at]!;
            const end = s.indexOf(quote, at + 1);
            if (end < 0) { at++; while (/\w/.test(s[at] ?? "")) at++; return single(); }
            const inner = s.slice(at + 1, end);
            at = end + 1;
            return parseType(inner, jvm);
        }
        if (eat("?")) return /[\w\\]/.test(s[at] ?? "") ? ref("Optional", single()) : OBJECT; // PHP's ?Type, or Java's <?>
        if (eat("[]")) return ref("List", single()); // Go
        if (eat("[")) { // Swift's [T] and [K: V]
            const first = union();
            const second = eat(":") ? union() : null;
            eat("]");
            return second ? ref("Map", first, second) : ref("List", first);
        }
        if (eat("(")) { const inner = union(); eat(")"); return inner; }

        const name = s.slice(at).match(/^[\w$\\.:]+/)?.[0].replace(/:+$/, "") ?? "";
        if (!name) { at = s.length; return OBJECT; }
        at += name.length;
        const short = name.split(/::|\\|\./).pop()!;
        const known = (jvm && KEEP.includes(short) ? undefined : Object.hasOwn(ALIASES, short) ? ALIASES[short] : undefined) ?? short;

        if (short === "map" && s[at] === "[") { // Go's map[K]V
            at++;
            const key = union();
            eat("]");
            return ref("Map", key, single());
        }
        if (short === "interface" && eat("{}")) return OBJECT;
        const args = s[at] === "<" ? (at++, list(">")) : s[at] === "[" && s[at + 1] !== "]" ? (at++, list("]")) : [];
        if (WRAPPERS.includes(short) && args[0]) return args[0];
        if (short === "Array") return ref("[]", args[0] ?? OBJECT);
        if (/^(Byte|Short|Int|Long|Float|Double|Boolean|Char)Array$/.test(short)) return ref("[]", parseType(short.slice(0, -5), jvm));
        return ref(NEED_ARGS.includes(short) && !args.length ? short : known, ...args);
    };

    const suffixed = (): TypeRef => {
        let type = single();
        for (;;) {
            if (eat("[]")) type = ref("[]", type);
            else if (eat("?") || eat("!")) type = s[at - 1] === "?" ? ref("Optional", type) : type;
            else if (eat("*") || eat("&")) continue;
            else return type;
        }
    };

    function union(): TypeRef {
        const parts = [suffixed()];
        while (eat("|")) parts.push(suffixed());
        const real = parts.filter((p) => p.name !== "void");
        if (parts.length === 1) return parts[0]!;
        if (real.length === 1) return real.length < parts.length ? ref("Optional", real[0]!) : real[0]!;
        return real.length ? OBJECT : ref("void");
    }

    return union();
}

export function typeText(t: TypeRef, inGeneric = false): string {
    if (t.name === "[]") return `${typeText(t.args[0] ?? OBJECT)}[]`;
    const name = inGeneric ? BOXED[t.name] ?? t.name : t.name;
    return t.args.length ? `${name}<${t.args.map((a) => typeText(a, true)).join(", ")}>` : name;
}

// Java's many collection types, narrowed to the few that every language has
const SIMPLE: Record<string, string> = {
    ArrayList: "List", LinkedList: "List", Collection: "List", Queue: "List", Deque: "List", Stream: "List", Iterator: "List",
    HashSet: "Set", TreeSet: "Set", HashMap: "Map", TreeMap: "Map",
    LocalDate: "Instant", LocalDateTime: "Instant", Path: "String", StringBuilder: "String",
};
const ARITY: Record<string, number> = { "[]": 1, List: 1, Set: 1, Optional: 1, Map: 2 };

export function simplify(t: TypeRef): TypeRef {
    const name = SIMPLE[t.name] ?? UNBOXED[t.name] ?? t.name;
    const args = t.args.map(simplify);
    while (args.length < (ARITY[name] ?? 0)) args.push(OBJECT);
    return { name, args };
}

// a type read from a language other than Java: no boxed numbers, and lists rather than arrays where those are the same thing
export function normalizeType(source: string, arraysAreLists: boolean): string {
    const walk = (t: TypeRef): TypeRef => ({
        name: t.name === "[]" && arraysAreLists ? "List" : !t.args.length && NEED_ARGS.includes(t.name) ? t.name : ALIASES[t.name] ?? UNBOXED[t.name] ?? t.name,
        args: t.args.map(walk),
    });
    return typeText(walk(parseType(source)));
}

export type TypeNames = Record<string, string | ((...args: string[]) => string)>;

// makes a function that writes types: "names" covers the built-in ones and "own" the classes in the diagram
export function typeWriter(names: TypeNames, own: (name: string, args: string[]) => string) {
    const write = (t: TypeRef): string => {
        const args = t.args.map(write);
        const known = Object.hasOwn(names, t.name) ? names[t.name] : undefined;
        if (typeof known === "function") return known(...args);
        if (known !== undefined) return known;
        if (JDK_TYPES.includes(t.name) && t.name !== "Object") return write(OBJECT);
        return own(t.name, args);
    };
    return (type?: string) => write(simplify(parseType(type)));
}

export const angled = (name: string, args: string[]) => (args.length ? `${name}<${args.join(", ")}>` : name);

export type Category = "number" | "boolean" | "string" | "list" | "set" | "map" | "optional" | "void" | "other";
export function categoryOf(type?: string): Category {
    const { name } = simplify(parseType(type));
    if (["byte", "short", "int", "long", "float", "double"].includes(name)) return "number";
    const named: Record<string, Category> = {
        boolean: "boolean", String: "string", List: "list", "[]": "list", Set: "set", Map: "map", Optional: "optional", void: "void",
    };
    return named[name] ?? "other";
}

export const namesIn = (type?: string): string[] => {
    const walk = (t: TypeRef): string[] => [t.name, ...t.args.flatMap(walk)];
    return walk(parseType(type));
};
