import { JDK_TYPES, PRIMITIVES } from "./types";
import type { Access, KnownModifier, Member, Modifier, Param } from "./uml";

export const ACCESS: Record<Access, { symbol: string; color: string }> = {
    public: { symbol: "+", color: "#15803D" },
    private: { symbol: "-", color: "#B91C1C" },
    protected: { symbol: "#", color: "#B45309" },
    package: { symbol: "~", color: "#0369A1" }, // Java's default access
};
const MODIFIERS: Record<KnownModifier, string> = {
    static: "#7E22CE",
    abstract: "#BE185D",
    final: "#9F1239",
    sealed: "#9F1239",
    "non-sealed": "#C2410C",
    default: "#4338CA",
    synchronized: "#0F766E",
    native: "#475569",
    transient: "#854D0E",
    volatile: "#A16207",
    strictfp: "#57534E",
};
const OTHER_COLORS = ["#0369A1", "#A21CAF", "#15803D", "#B45309"];
export const modifierColor = (mod: Modifier) =>
    (Object.hasOwn(MODIFIERS, mod) ? MODIFIERS[mod as KnownModifier] : OTHER_COLORS[[...mod].reduce((sum, c) => sum + c.charCodeAt(0), 0) % OTHER_COLORS.length]!);
export const isModifier = (text: unknown): text is Modifier => typeof text === "string" && /^[a-z][\w-]{0,29}$/i.test(text);
// a control in the color of what it is set to
export const tint = (color: string) => ({ color, backgroundColor: `${color}12`, borderColor: `${color}55` });

export const NAME_COLOR = "#1E293B";

const KOTLIN_TYPES = ["Any", "Int", "Array"];
export const typeColor = (type: string) => {
    const base = type.split(/[<\[.?]/)[0]!; // "List<User>" -> "List", "int[]" -> "int"
    if (base === "void" || base === "Unit") return "#64748B";
    if (PRIMITIVES.includes(base)) return "#1D4ED8";
    if (JDK_TYPES.includes(base) || KOTLIN_TYPES.includes(base)) return "#0E7490";
    return "#A21CAF"; // your own types
};

const modText = (mods: Modifier[] = []) => mods.map((m) => `${m} `).join("");
export const paramText = (p: Param) => `${modText(p.mods)}${p.name}: ${p.type}`;

// one line of UML, such as "+ static find(name: String): User"
export function memberText({ access, mods, name, params, type }: Member): string {
    const list = params ? `(${params.map(paramText).join(", ")})` : "";
    return `${ACCESS[access].symbol} ${modText(mods)}${name}${list}${type ? `: ${type}` : ""}`;
}

// an abstract method has no body, so it can't be any of these at the same time
const NOT_ABSTRACT: Modifier[] = ["static", "final", "default", "synchronized", "native", "strictfp"];
export function toggleModifier(member: Member, mod: Modifier, on: boolean): Member {
    const rest = (member.mods ?? []).filter((m) => m !== mod
        && !(on && mod === "abstract" && NOT_ABSTRACT.includes(m)) && !(on && m === "abstract" && NOT_ABSTRACT.includes(mod)));
    const mods = on ? [...rest, mod] : rest;
    return { ...member, mods: mods.length ? mods : undefined };
}

const isName = (text: string) => /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(text);

export const isClassName = (text: string) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text);
export const isPackage = (text: string) => /^\w+(\.\w+)*$/.test(text);

export const trimmed = (m: Member): Member => ({
    ...m, name: m.name.trim(), type: m.type?.trim() || undefined, params: m.params?.map((p) => ({ ...p, name: p.name.trim(), type: p.type.trim() || "Object" })),
});

// what is wrong with a field or method, if anything; names in "known" were imported, and can be ones nobody could type
export function problemWith({ name, params }: Member, known: string[]): string | undefined {
    const word = params ? "method" : "field";
    if (!name) return `Give every ${word} a name, or remove it.`;
    const names = (params ?? []).map((p) => p.name);
    if (names.includes("")) return `Give every parameter of ${name} a name, or remove it.`;
    const bad = [name, ...names].find((n) => !isName(n) && !known.includes(n));
    if (bad) return `"${bad}" can't be a name. Use letters, numbers and _, and don't start with a number.`;
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) return `${name} has two parameters called ${twice}.`;
}
