import { categoryOf, JDK_PACKAGES, namesIn, parseType, typeText, type Category } from "../types";
import {
    ancestorsOf, cap, constructorsOf, getterName, has, inheritedFields, instanceFields, isStatic, parentsOf, setterName,
    type Diagram, type Kind, type LanguageId, type Member, type UmlNode,
} from "../uml";

export type Language = {
    id: LanguageId;
    label: string;
    aceMode: string;
    extensions: string[]; // the first is used for new files
    color: string;
    fileName?: (id: string) => string; // without the extension
    // interface methods a class has to repeat: "default" when interfaces can't hold code, "abstract" for abstract classes
    stubs?: ("default" | "abstract")[];
    keeps?: (m: Member) => boolean; // odd member names, such as "aria-label", that the language can write
    generate: (c: Context) => string;
};

export type Context = ReturnType<typeof contextOf>;

// a class in the diagram called "Path" or "Box" must not turn into the built-in type, so they are marked while generating
const OWN = "__own";
export const unmark = (code: string) => code.replaceAll(OWN, "");
function markOwnTypes(diagram: Diagram): Diagram {
    const own = new Set(diagram.nodes.map((n) => n.id));
    const mark = (type: string) => type.replace(/\w+/g, (word) => (own.has(word) ? word + OWN : word));
    const markMember = (m: Member): Member => ({
        ...m, type: m.type && mark(m.type), params: m.params?.map((p) => ({ ...p, type: mark(p.type) })),
    });
    return { ...diagram, nodes: diagram.nodes.map((n) => ({ ...n, fields: n.fields?.map(markMember), methods: n.methods?.map(markMember) })) };
}

export const isPlain = (name: string) => /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name);
const DOLLARS: LanguageId[] = ["java", "kotlin", "typescript", "javascript", "cpp"];
const bare = (name: string) => name.replace(/^(["'`])(.*)\1$/, "$2");

// "aria-label" becomes "ariaLabel", and Ruby's "valid?" and "name=" become "isValid" and "setName"
function plainName(name: string, dollars = true): string {
    if (isPlain(name) && (dollars || !name.includes("$"))) return name;
    const word = name
        .replace(/^(\w+)\?$/, (_, w: string) => (/^(is|has|can)(_|[A-Z])/.test(w) ? w : `is${cap(w)}`))
        .replace(/^(\w+)=$/, (_, w: string) => `set${cap(w)}`);
    const plain = word.split(/[^\p{L}\p{N}_]+/u).filter(Boolean).map((part, i) => (i ? cap(part) : part)).join("");
    return plain ? plain.replace(/^(?=\p{N})/u, "_") : "member";
}

// gives every odd name a new one that isn't there yet, so a class and its parents still agree
export function renamer(names: string[], dollars = true) {
    const isFine = (name: string) => isPlain(name) && (dollars || !name.includes("$"));
    const used = new Set(names.filter(isFine));
    const renamed = new Map<string, string>();
    for (const name of names) {
        if (isFine(name) || renamed.has(name)) continue;
        const plain = plainName(name, dollars);
        let next = plain;
        for (let count = 2; used.has(next); count++) next = `${plain}${count}`;
        used.add(next);
        renamed.set(name, next);
    }
    return (name: string) => renamed.get(name) ?? name;
}

// makes sure the language can write every name
function withPlainNames(diagram: Diagram, { id, keeps = () => false }: Language): Diagram {
    const dollars = DOLLARS.includes(id);
    const tidy = (list: Member[] = []) => list.map((m) => ({ ...m, name: bare(m.name) }));
    const fixAll = (lists: Member[][]) => {
        const fix = renamer(lists.flat().filter((m) => !keeps(m)).map((m) => m.name), dollars);
        return lists.map((list) => list.map((m) => (keeps(m) ? m : { ...m, name: fix(m.name) })));
    };
    const fixParams = (m: Member): Member => {
        const params = m.params?.map((p) => ({ ...p, name: bare(p.name) }));
        const fix = renamer(params?.map((p) => p.name) ?? [], dollars);
        return { ...m, params: params?.map((p) => ({ ...p, name: fix(p.name) })) };
    };
    const word = (text: string) => bare(text).replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^(?=\p{N}|$)/u, "_");
    const fields = fixAll(diagram.nodes.map((n) => tidy(n.fields)));
    const methods = fixAll(diagram.nodes.map((n) => tidy(n.methods).map(fixParams)));
    return {
        ...diagram,
        nodes: diagram.nodes.map((n, i) => ({
            ...n,
            package: n.package?.split(".").filter(Boolean).map(word).join("."),
            constants: n.constants && [...new Set(n.constants.map(word))],
            fields: fields[i],
            methods: methods[i],
        })),
    };
}

const signature = (m: Member) => `${m.name}(${(m.params ?? []).map((p) => typeText(parseType(p.type))).join()})`;

// adds the interface methods that a class gets for free in Java: its getters and setters, and what "stubs" asks for
function withStubs(diagram: Diagram, { id, stubs = [] }: Language): Diagram {
    if (id === "java") return diagram;
    const added = (node: UmlNode): Member[] => {
        const above = ancestorsOf(node.id, diagram);
        const classes = [node, ...above.filter((a) => a.kind !== "interface")];
        const written = new Set(classes.flatMap((a) => a.methods ?? []).map(signature));
        const accessorsIn = (a: UmlNode) => instanceFields(a).flatMap((f) =>
            a.kind === "record" ? [`${f.name}/0`] : [`${getterName(f)}/0`, `${setterName(f)}/1`]);
        const accessors = new Set(classes.flatMap(accessorsIn));
        const isAccessor = (m: Member, names = accessors) => names.has(`${m.name}/${m.params?.length ?? 0}`);
        // a getter can also be what an abstract parent asks for
        const own = new Set(accessorsIn(node));
        const mine = new Set((node.methods ?? []).map(signature));
        const asked = new Map(classes.slice(1).flatMap((a) => a.methods ?? []).filter((m) => has(m, "abstract") && isAccessor(m, own) && !mine.has(signature(m)))
            .map((m) => [signature(m), { ...m, mods: [] }]));
        const direct = parentsOf(node.id, diagram.links).filter((p) => above.some((a) => a.id === p && a.kind === "interface"));
        const reached = above.filter((a) => a.kind === "interface" && direct.some((p) => p === a.id || ancestorsOf(p, diagram).includes(a)));
        return [...asked.values(), ...reached.flatMap((a) => a.methods ?? []).flatMap((m) => {
            if (isStatic(m) || m.access === "private" || written.has(signature(m))) return [];
            written.add(signature(m));
            if (has(m, "default") ? stubs.includes("default") : isAccessor(m)) return [{ ...m, mods: [] }];
            return node.kind === "abstract" && !has(m, "default") && stubs.includes("abstract") ? [{ ...m, mods: ["abstract" as const] }] : [];
        })];
    };
    return {
        ...diagram,
        nodes: diagram.nodes.map((n) => {
            const more = n.kind === "interface" || n.kind === "annotation" ? [] : added(n);
            return more.length ? { ...n, methods: [...(n.methods ?? []), ...more] } : n;
        }),
    };
}

// every class linked to this one by inheritance, however far away
function relativesOf(node: UmlNode, { nodes, links }: Diagram): UmlNode[] {
    const found = new Set([node.id]);
    const parents = links.filter((l) => l.type === "extends" || l.type === "implements");
    for (const id of found) for (const l of parents) {
        if (l.from === id) found.add(l.to);
        if (l.to === id) found.add(l.from);
    }
    return nodes.filter((n) => found.has(n.id));
}

// everything a generator needs to know about one class
export function contextOf(original: UmlNode, unmarked: Diagram, language: Language) {
    const diagram = withStubs(withPlainNames(markOwnTypes(unmarked), language), language);
    const { nodes, links } = diagram;
    const find = (id: string) => nodes.find((n) => n.id === unmark(id));
    const node = find(original.id) ?? original;
    const isType = (n?: UmlNode) => n?.kind === "interface";
    const parents = parentsOf(node.id, links).filter((id) => id !== node.id);
    const ancestors = ancestorsOf(node.id, diagram);
    const superclass = node.kind === "class" || node.kind === "abstract"
        ? parentsOf(node.id, links, "extends").find((id) => !isType(find(id)))
        : undefined;
    const fields = node.fields ?? [];
    const methods = node.methods ?? [];

    const superNode = superclass ? find(superclass) : undefined;
    const classesAbove = ancestors.filter((a) => a.kind !== "interface");
    const relatives = relativesOf(node, diagram);
    const originals = new Map<Member, Member>(); // methods that got a number, by their new self
    const signed = (m: Member) => signature(originals.get(m) ?? m);
    const overloads = new Map<string, string[]>();
    // the classes a member of this one can get in the way of
    const family = [node, ...ancestors, ...nodes.filter((n) => ancestorsOf(n.id, diagram).includes(node))];
    const declaring = (m: Member, statics = false) => ancestors.filter((a) =>
        a.methods?.some((other) => other.access !== "private" && isStatic(other) === statics && signature(other) === signed(m)));

    // other classes in the diagram that this one mentions
    const mentioned = new Set([...fields, ...methods, ...inheritedFields(node, diagram)]
        .flatMap((m) => [m.type, ...(m.params ?? []).map((p) => p.type)])
        .flatMap(namesIn)
        .map(unmark));
    const uses = nodes.filter((n) => n.id !== node.id && (mentioned.has(n.id) || parents.includes(n.id)));

    return {
        id: node.id,
        kind: node.kind as Kind,
        package: node.package,
        constants: node.constants ?? [],
        fields,
        methods,
        instance: instanceFields(node),
        statics: fields.filter(isStatic),
        constructors: constructorsOf(node, "java", diagram),
        inherited: node.kind === "record" ? [] : inheritedFields(node, diagram),
        superclass,
        // what the parent's constructor takes
        superArgs: superNode ? [...inheritedFields(superNode, diagram), ...instanceFields(superNode)] : [],
        interfaces: parents.filter((id) => id !== superclass),
        // without the ones another parent brings along, and always in the same order, which Python insists on
        ownInterfaces: parents.filter((id) => id !== superclass && !parents.some((p) => p !== id && ancestorsOf(p, diagram).some((a) => a.id === id)))
            .sort((a, b) => ancestorsOf(b, diagram).length - ancestorsOf(a, diagram).length || (a < b ? -1 : 1)),
        extended: links.some((l) => l.to === node.id && l.type === "extends"),
        uses,
        mentioned,
        ancestors,
        family,
        nodes,
        find,
        // gives overloads a number: the second "eval" becomes "eval2" in every related class
        // "written" is what tells two methods apart, for languages that have overloads
        methodsOf: (n: UmlNode = node, written: (m: Member) => string = () => ""): Member[] => {
            const number = (m: Member) => {
                const key = `${m.name}(${written(m)})`;
                const known = overloads.get(key) ?? overloads.set(key, []).get(key)!;
                const at = known.indexOf(signature(m));
                return at < 0 ? known.push(signature(m)) : at + 1;
            };
            if (!overloads.size) relatives.flatMap((r) => r.methods ?? []).forEach(number);
            return (n.methods ?? []).map((m) => {
                const count = number(m);
                if (count < 2) return m;
                const renamed = { ...m, name: m.name.replace(/[?!=]?$/, (end) => `${count}${end}`) };
                originals.set(renamed, m);
                return renamed;
            });
        },
        isRelative: (name: string) => relatives.some((r) => r.id === name),
        // a field and a method can't share a name in most languages, so the field gives way
        fieldName: (f: Member, nameOf = (m: Member) => m.name) =>
            family.some((n) => n.methods?.some((m) => nameOf(m) === nameOf(f))) ? `${f.name}_` : f.name,
        // true when a parent class already has the field
        inheritsField: (f: Member) => classesAbove.some((a) => a.fields?.some((o) => o.name === f.name && isStatic(o) === isStatic(f) && o.access !== "private")),
        // true when an interface asks for the field
        implementsField: (f: Member) => ancestors.some((a) => a.kind === "interface" && instanceFields(a).some((o) => o.name === f.name)),
        parentInterfaces: (id: string) => parentsOf(id, links).filter((p) => isType(find(p))),
        isAbstract: (m: Member) =>
            node.kind === "interface" ? !has(m, "default") && !isStatic(m) && m.access !== "private" : has(m, "abstract"),
        // how many parents up a method is that can stand in for the one this interface asks for, or 0
        parentWith: (m: Member, face: UmlNode) => {
            const seen = new Set([node.id]);
            const superOf = (id: string) => parentsOf(id, links, "extends").map(find).find((n) => n && !isType(n) && !seen.has(n.id));
            for (let at = superOf(node.id); at; at = superOf(at.id)) {
                seen.add(at.id);
                if (!at.methods?.some((o) => !isStatic(o) && o.access !== "private" && signature(o) === signed(m))) continue;
                const faces = ancestorsOf(at.id, diagram).filter((a) => isType(a) && a.methods?.some((o) => o.name === (originals.get(m) ?? m).name));
                return faces.length < 2 && faces.every((a) => a === face) ? seen.size - 1 : 0;
            }
            return 0;
        },
        // where a method was first declared, if it was above this class
        overrides: (m: Member): "class" | "interface" | null => {
            if (isStatic(m)) return null;
            const from = declaring(m);
            return from.some((a) => a.kind !== "interface") ? "class" : from.length ? "interface" : null;
        },
        overridesStatic: (m: Member) => isStatic(m) && declaring(m, true).some((a) => a.kind !== "interface"),
        // the topmost class with the method, or the topmost interface when no class has it
        origin: (m: Member) => {
            const from = declaring(m);
            const owner = from.findLast((a) => a.kind !== "interface") ?? from.at(-1);
            return owner && { owner: owner.id, access: owner.methods!.find((other) => signature(other) === signed(m))!.access };
        },
    };
}

// full names of everything used from other packages, for the languages that have packages
export function qualifiedImports(c: Context, jdk = true): string[] {
    const own = c.uses.filter((n) => (n.package || !jdk) && n.package !== c.package).map((n) => (n.package ? `${n.package}.${n.id}` : n.id)); // Java can't import a class without a package
    const builtIn = jdk
        ? Object.entries(JDK_PACKAGES).flatMap(([pkg, names]) =>
            names.filter((name) => c.mentioned.has(name) && !c.find(name)).map((name) => `${pkg}.${name}`))
        : [];
    return [...own, ...builtIn].sort();
}

export const block = (head: string, body: string[], open = " {", close = "}") =>
    body.length ? [head + open, ...body.map((line) => line && `    ${line}`), close] : [`${head}${open}${close}`];

// puts a blank line between the chunks that have something in them
export const spaced = (chunks: string[][]) =>
    chunks.filter((chunk) => chunk.length > 0).flatMap((chunk, i) => (i ? ["", ...chunk] : chunk));

export const file = (...chunks: string[][]) => `${spaced(chunks).join("\n")}\n`;

export const snake = (s: string) =>
    /^[A-Z0-9_]+$/.test(s) ? s.toLowerCase() : s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2").toLowerCase();
export const pascal = (s: string) =>
    (/^[A-Z0-9_]+$/.test(s) ? s.toLowerCase() : s).replace(/(^|_)([a-z0-9])/g, (_, __, ch: string) => ch.toUpperCase()).replace(/^(?=\d)/, "_");

// writes a built-in type's full name when a class in the diagram has the same short one
export const qualifier = (c: Pick<Context, "find">, full: Record<string, string>) => (type: string) =>
    type.replace(/(?<![\w.:])\w+/g, (word) => (Object.hasOwn(full, word) && c.find(word) ? full[word]! : word));

// a starting value for a type
export const zero = (values: Partial<Record<Category, string>> & { other: string }) => (type?: string) =>
    values[categoryOf(type)] ?? values.other;

// keeps names like "class" from breaking the code
export const escaper = (words: string, fix: (name: string) => string) => {
    const reserved = new Set(words.split(" "));
    return (name: string) => (reserved.has(name) ? fix(name) : name);
};
