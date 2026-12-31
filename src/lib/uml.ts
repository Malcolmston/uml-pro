export type Access = "public" | "private" | "protected" | "package";
export type KnownModifier =
    | "static" | "abstract" | "final" | "sealed" | "non-sealed" | "default"
    | "synchronized" | "native" | "transient" | "volatile" | "strictfp";
export type Modifier = KnownModifier | (string & {}); // people can add their own, such as "async"
export type Param = { name: string; type: string; mods?: Modifier[] };
export type Member = {
    access: Access;
    name: string;
    mods?: Modifier[];
    params?: Param[]; // only for methods
    type?: string; // constructors have none
};

export type Kind = "class" | "abstract" | "interface" | "enum" | "record" | "annotation";
export type Relation = "extends" | "implements" | "composition" | "aggregation" | "association" | "dependency";
export type LanguageId =
    | "java" | "kotlin" | "typescript" | "javascript" | "python" | "csharp"
    | "cpp" | "go" | "rust" | "swift" | "php" | "ruby";

// a runtime or program that classes live in, drawn as a block around them
export type UmlHost = { id: string; language: LanguageId; level: number };

export type UmlNode = { hiddenFromAI?: boolean;
    id: string;
    kind: Kind;
    level: number; // 0 is the top of its package, host or diagram
    host?: string; // the id of a UmlHost
    package?: string; // such as "com.example.app"
    stereotype?: string; // shown in place of the kind, such as "script .kts"
    tags?: string[];
    constants?: string[];
    fields?: Member[];
    methods?: Member[];
};

// "from" is the child or owner, "to" is the parent or part
export type UmlLink = { hiddenFromAI?: boolean; from: string; to: string; type: Relation; label?: string };

// a card with text; "on" is the class it is about
export type UmlNote = { hiddenFromAI?: boolean; id: string; kind: "note" | "error"; text: string; on?: string };

export type Diagram = { hosts: UmlHost[]; nodes: UmlNode[]; links: UmlLink[]; notes?: UmlNote[] };

export const has = (m: Member, mod: Modifier) => m.mods?.includes(mod) ?? false;
export const isStatic = (m: Member) => has(m, "static");
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const asParams = (list: Member[]): Param[] => list.map((f) => ({ name: f.name, type: f.type ?? "Object" }));

export const instanceFields = (node: UmlNode) => (node.fields ?? []).filter((f) => !isStatic(f));

export function parentsOf(id: string, links: UmlLink[], type?: "extends" | "implements"): string[] {
    return links
        .filter((l) => l.from === id && (type ? l.type === type : l.type === "extends" || l.type === "implements"))
        .map((l) => l.to);
}

// every class above this one, nearest first
export function ancestorsOf(id: string, { nodes, links }: Diagram): UmlNode[] {
    const found: UmlNode[] = [];
    const visit = (name: string) => {
        for (const parent of parentsOf(name, links)) {
            const node = nodes.find((n) => n.id === parent);
            if (!node || node.id === id || found.includes(node)) continue;
            found.push(node);
            visit(parent);
        }
    };
    visit(id);
    return found;
}

// the fields a constructor has to hand to its parent, topmost parent first; a name used twice counts where it is lowest
export function inheritedFields(node: UmlNode, diagram: Diagram): Member[] {
    const own = new Set(instanceFields(node).map((f) => f.name));
    return ancestorsOf(node.id, diagram)
        .filter((n) => n.kind === "class" || n.kind === "abstract")
        .reverse()
        .flatMap(instanceFields)
        .filter((f, i, all) => !own.has(f.name) && all.findLastIndex((other) => other.name === f.name) === i);
}

export const languageOf = (node: UmlNode, hosts: UmlHost[]): LanguageId => {
    if (!node.host) return "java";
    const host = hosts.find((h) => h.id === node.host);
    if (!host) throw new Error(`"${node.id}" is in host "${node.host}", which is not in hosts`);
    return host.language;
};

export function constructorsOf(node: UmlNode, language: LanguageId, diagram: Diagram): Member[] {
    const { id, kind } = node;
    if (kind === "interface" || kind === "enum" || kind === "annotation") return [];

    const all = [...(kind === "record" ? [] : inheritedFields(node, diagram)), ...instanceFields(node)];
    const finals = all.filter((f) => has(f, "final"));
    // Java overloads: one constructor for the final fields and one for all of them
    const argLists = language !== "java" || kind === "record" || finals.length === all.length ? [all] : [finals, all];

    return argLists.map((args) => ({
        access: kind === "abstract" ? "protected" : "public",
        name: id,
        params: asParams(args),
    }));
}

export const getterName = (f: Member) => (f.type === "boolean" ? "is" : "get") + cap(f.name);
export const setterName = (f: Member) => `set${cap(f.name)}`;

// getters and setters, or a record's accessors, by group name; only Java needs them written out
export function accessorsOf({ kind, fields = [] }: UmlNode, language: LanguageId): Record<string, Member[]> {
    if (language !== "java" || kind === "interface" || kind === "annotation") return {};

    // accessors of a static field are static too
    const accessor = (f: Member, name: string, params: Member[], type = f.type): Member => ({
        access: "public", mods: isStatic(f) ? ["static"] : [], name, params: asParams(params), type,
    });
    if (kind === "record") return { accessors: fields.filter((f) => !isStatic(f)).map((f) => accessor(f, f.name, [])) };
    return {
        getters: fields.map((f) => accessor(f, getterName(f), [])),
        setters: fields.filter((f) => !has(f, "final")).map((f) => accessor(f, setterName(f), [f], "void")),
    };
}
