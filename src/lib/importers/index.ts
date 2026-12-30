import { Language, Parser } from "web-tree-sitter";
import { languageById } from "../languages";
import { namesIn, normalizeType } from "../types";
import { getterName, setterName, type Diagram, type LanguageId, type Member, type UmlLink, type UmlNode } from "../uml";
import { cpp } from "./cpp";
import { csharp } from "./csharp";
import { go } from "./go";
import { CORE, GRAMMARS, PLAIN_TYPESCRIPT } from "./grammars";
import { java } from "./java";
import { kotlin } from "./kotlin";
import { php } from "./php";
import { pythonImporter } from "./python";
import { closed, PREPARE, REPAIRS } from "./repairs";
import { ruby } from "./ruby";
import { rust } from "./rust";
import { swift } from "./swift";
import type { Found, Importer } from "./syntax";
import { typescript } from "./typescript";

const IMPORTERS: Record<LanguageId, Importer> = {
    java, kotlin, typescript, javascript: typescript, python: pythonImporter, csharp, cpp, go, rust, swift, php, ruby,
};
const PER_ROW = 4;

let ready: Promise<void> | undefined;
const grammars = new Map<string, Promise<Language>>();

async function parse(code: string, language: LanguageId, grammar = GRAMMARS[language]) {
    ready ??= Parser.init({ locateFile: () => CORE });
    await ready;
    if (!grammars.has(grammar)) grammars.set(grammar, Language.load(grammar));
    const parser = new Parser().setLanguage(await grammars.get(grammar)!);
    const tree = parser.parse(code);
    const found = tree ? IMPORTERS[language](tree.rootNode).filter((f) => f.id) : [];
    const unread = tree?.rootNode.hasError ? 1 + tree.rootNode.descendantsOfType("ERROR").reduce((n, e) => n + (e?.text.length ?? 0), 0) : 0;
    tree?.delete();
    parser.delete();
    return { found, unread };
}

async function read(code: string, language: LanguageId): Promise<Found[]> {
    const prepared = PREPARE[language]?.(code) ?? code;
    const first = await parse(prepared, language);
    if (!first.unread) return first.found;
    // the grammars are older than the languages, so code they trip over gets a second try, and the reading that skips less wins
    const repaired = closed(REPAIRS[language]?.(prepared) ?? prepared);
    const again = await parse(repaired, language, language === "typescript" ? PLAIN_TYPESCRIPT : undefined);
    return again.unread < first.unread ? again.found : first.found;
}

const signature = (m: Member) => `${m.name}(${m.params?.map((p) => p.type).join()})`;
// a field and the property around it often share a name; the one that can be seen from outside stays
function unique(list: Member[], key: (m: Member) => string): Member[] {
    const kept = new Map<string, Member>();
    for (const m of list.filter((x) => x.name)) if (!kept.has(key(m)) || (kept.get(key(m))!.access === "private" && m.access !== "private")) kept.set(key(m), m);
    return [...kept.values()];
}

function merge(a: Found, b: Found): Found {
    const main = b.part === "extra" ? a : a.part === "extra" || a.kind === "class" ? b : a;
    return {
        ...main,
        constants: [...new Set([...a.constants, ...b.constants])], fields: [...a.fields, ...b.fields],
        methods: [...a.methods, ...b.methods], parents: [...a.parents, ...b.parents],
    };
}

export type Source = { language: LanguageId; code: string };

// reads classes out of source code and adds them to a diagram
export async function importCode(sources: Source[], diagram: Diagram): Promise<{ diagram: Diagram; names: string[] }> {
    const all = new Map<string, Found & { language: LanguageId }>();
    for (const { language, code } of sources) {
        for (const f of await read(code, language)) {
            const old = all.get(f.id);
            const joins = old?.language === language && (old.part || f.part);
            if (joins || !old || f.part !== "extra") all.set(f.id, { ...(joins ? merge(old, f) : f), language });
        }
    }
    const latest = [...all.values()].filter((f) => f.part !== "extra").map((f) => ({ ...normalize(f, f.language), language: f.language }));
    const names = latest.map((f) => f.id);

    // each language gets a host of its own, or joins one that is already there
    const hosts = [...diagram.hosts];
    const hostFor = (language: LanguageId) => {
        const known = hosts.find((h) => h.language === language);
        if (known) return known.id;
        const { label } = languageById(language);
        const id = hosts.some((h) => h.id === label) ? `${label} import` : label;
        hosts.push({ id, language, level: Math.max(-1, ...hosts.map((h) => h.level)) + 1 });
        return id;
    };

    const kept = diagram.nodes.filter((n) => !names.includes(n.id));
    const kindOf = (id: string) => latest.find((f) => f.id === id)?.kind ?? kept.find((n) => n.id === id)?.kind;
    const links: UmlLink[] = diagram.links.filter((l) => !names.includes(l.from));
    const add = (link: UmlLink) => {
        if (link.from !== link.to && kindOf(link.to) && !links.some((l) => l.from === link.from && l.to === link.to)) links.push(link);
    };
    for (const f of latest) {
        for (const parent of f.parents) {
            const isInterface = kindOf(parent.name) === "interface";
            const type = isInterface ? (f.kind === "interface" ? "extends" : "implements") : parent.type ?? "extends";
            add({ from: f.id, to: parent.name, type });
        }
        for (const name of f.fields.flatMap((field) => namesIn(field.type))) add({ from: f.id, to: name, type: "association" });
    }

    // parents go above their children, a few to a row
    const depths = new Map<string, number>();
    const depthOf = (id: string, seen: string[] = []): number => {
        if (depths.has(id)) return depths.get(id)!;
        if (seen.includes(id)) return 0;
        const parents = links.filter((l) => l.from === id && (l.type === "extends" || l.type === "implements") && names.includes(l.to));
        const depth = parents.length ? 1 + Math.max(...parents.map((l) => depthOf(l.to, [...seen, id]))) : 0;
        depths.set(id, depth);
        return depth;
    };
    const rows = new Map<string, number>();
    const start = (host: string) => Math.max(-1, ...kept.filter((n) => n.host === host).map((n) => n.level)) + 1;
    let row = -1;
    for (const depth of [...new Set(names.map((id) => depthOf(id)))].sort((a, b) => a - b)) {
        names.filter((id) => depthOf(id) === depth).forEach((id, i) => {
            if (i % PER_ROW === 0) row++;
            rows.set(id, row);
        });
    }

    const nodes = latest.map(({ language, parents, part, ...f }): UmlNode => {
        const host = hostFor(language);
        return { ...f, tags: diagram.nodes.find((n) => n.id === f.id)?.tags, methods: withoutAccessors(f, language), host, level: start(host) + rows.get(f.id)! };
    });
    return { diagram: { ...diagram, hosts, nodes: [...kept, ...nodes], links }, names };
}

const LISTS_ONLY: LanguageId[] = ["typescript", "javascript", "python", "php", "swift", "go"];
function normalize(f: Found, language: LanguageId): Found {
    // "self" and the like mean the class they are written in
    const fix = (type: string) => (language === "java" ? type : normalizeType(type, LISTS_ONLY.includes(language)).replace(/\b(self|Self|static|this)\b/g, f.id));
    const fixMember = (m: Member): Member => ({ ...m, type: m.type && fix(m.type), params: m.params?.map((p) => ({ ...p, type: fix(p.type) })) });
    return { ...f, fields: unique(f.fields, (m) => m.name).map(fixMember), methods: unique(f.methods.map(fixMember), signature) };
}

// the diagram writes Java's getters and setters itself, so they aren't kept as methods
function withoutAccessors({ kind, fields, methods }: Omit<Found, "parents" | "part">, language: LanguageId) {
    if (language !== "java") return methods;
    return methods.filter((m) => {
        const count = m.params?.length ?? 0;
        return !fields.some((f) =>
            (count === 0 && m.name === (kind === "record" ? f.name : getterName(f))) || (count === 1 && kind !== "record" && m.name === setterName(f)));
    });
}
