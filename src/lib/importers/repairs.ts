import type { LanguageId } from "../uml";

const PARENS = String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
const rx = (source: TemplateStringsArray, ...parts: string[]) => new RegExp(String.raw(source, ...parts), "g");

// changes that every file needs, because the grammar goes wrong without reporting an error
export const PREPARE: Partial<Record<LanguageId, (code: string) => string>> = {
    // "class A : B by b {" is read as a call to b with a block, which hides the class body,
    // and a constructor on the lines below the name isn't read as part of the class
    kotlin: (code) => code.replace(/(\bclass\s+\w+(?:<[^>{]*>)?)\s*\n\s*((?:@[\w.]+\s+)*(?:(?:private|internal|protected|public)\s+)?constructor\b)/g, (_, name: string, rest: string) => `${name} ${rest.replace(/\s+/g, " ")}`)
        .replace(/^((?:[\w@]+[ \t]+)*(?:class|object)\b[^{}]*?)\s+by\s+(?!lazy\b)[\w.]+(?=\s*\{)/gm, "$1"),
    // the MACRO in "class MACRO Name {" is taken for the name
    cpp: (code) => code.replace(rx`(\b(?:class|struct|union)\s+)[A-Z][A-Z0-9_]+(?:${PARENS})?\s+(?=\w+\s*(?:final\s*)?(?::(?!:)|\{))`, "$1"),
    // a string such as #"..."# spoils the reading of later files, and #if can be half a block
    swift: (code) => code.replace(/(?<=[\s(,=:[])(#+)"(?:""[\s\S]*?""|[^\n]*?)"\1/g, '""').replace(/^[ \t]*#(if|else|elseif|endif)\b.*$/gm, ""),
};

// adds the braces that a cut off file is missing
export const closed = (code: string) => code + "\n}".repeat(Math.max(0, code.split("{").length - code.split("}").length));

// rewrites newer syntax, and macros, that a grammar can't read; only used when the code didn't parse as it is
export const REPAIRS: Partial<Record<LanguageId, (code: string) => string>> = {
    typescript: (code) => code.replace(/\bimport\(["'][^"']*["']\)\./g, ""),
    kotlin: (code) => code.replace(/\bfun\s+interface\b/g, "interface").replace(/\}/g, "\n}"),
    swift: (code) => code.replace(/#(?!available|unavailable|selector|keyPath|file|line|function|warning|error)(?=[A-Za-z])/g, "").replace(/\bthrows\(\w+\)/g, "throws"),
    csharp: (code) => code
        .replace(/\$*"""[\s\S]*?"""/g, '""')
        .replace(/\breadonly\s+(?=record\b)/g, "")
        // class A(int x) : B(x)
        .replace(rx`(\b(?:class|struct)\s+\w+(?:<[^>{]*>)?)\s*${PARENS}(\s*:\s*[\w.<>, ]+?${PARENS})?`, (_, head: string, base = "") => head + base.replace(/\([\s\S]*$/, "")),
    cpp: (code) => code
        .replace(rx`(?<!#\s*\w+[ \t]+)\b(?:[A-Z][A-Z0-9]*_[A-Z0-9_]*|U(?:PROPERTY|FUNCTION|CLASS|STRUCT|ENUM))\b(?:${PARENS})?;?(?=\s+[\w~:#]|\s*$)`, "")
        .replace(/\b(signals|Q_SIGNALS)\s*:/g, "public:").replace(/\b(public|protected|private)\s+(slots|Q_SLOTS)\s*:/g, "$1:"),
    // constants inside an enum
    php: (code) => code.replace(/\benum\s+\w+[^{]*\{[\s\S]*?(?=\n\}|$)/g, (body) => body.replace(/((public|private|protected|final)\s+)*\bconst\s[^;]*;/g, "")),
};
