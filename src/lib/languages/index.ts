import type { Diagram, LanguageId, UmlNode } from "../uml";
import { contextOf, unmark, type Language } from "./context";
import { cpp } from "./cpp";
import { csharp } from "./csharp";
import { go } from "./go";
import { java } from "./java";
import { kotlin } from "./kotlin";
import { php } from "./php";
import { python } from "./python";
import { ruby } from "./ruby";
import { rust } from "./rust";
import { swift } from "./swift";
import { javascript, typescript } from "./typescript";

export const LANGUAGES: Language[] = [java, kotlin, typescript, javascript, python, csharp, cpp, go, rust, swift, php, ruby];

export const languageById = (id: LanguageId) => LANGUAGES.find((l) => l.id === id)!;
export const languageOfFile = (name: string) => LANGUAGES.find((l) => l.extensions.includes(name.split(".").pop()!.toLowerCase()));

export const fileNameOf = (node: UmlNode, id: LanguageId) => {
    const language = languageById(id);
    return `${language.fileName?.(node.id) ?? node.id}.${language.extensions[0]}`;
};

export const generateCode = (node: UmlNode, diagram: Diagram, id: LanguageId) =>
    unmark(languageById(id).generate(contextOf(node, diagram, languageById(id))));
