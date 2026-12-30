import { fileNameOf, generateCode, languageById } from "@/lib/languages";
import { layout } from "@/lib/layout";
import type { Saved } from "@/lib/saved";
import { languageOf } from "@/lib/uml";

// the classes a text points at with @, such as "@Order"
export const mentionsIn = (text: string, names: string[]) =>
    names.filter((name) => text.split(`@${name}`).slice(1).some((rest) => !/^[\p{L}\p{N}_$]/u.test(rest)));

// what the assistant gets to see: the whole diagram, and the code of the classes that were mentioned
export function contextOf({ diagram, offsets }: Saved, question: string): string {
    const { boxes } = layout(diagram, {}, offsets, 0);
    const classes = boxes.map(({ node: { id, level, ...node }, language, x, y, width, height }) =>
        ({ name: id, language, ...node, at: [x, y, width, height].map(Math.round) }));
    const code = mentionsIn(question, diagram.nodes.map((n) => n.id)).map((id) => {
        const node = diagram.nodes.find((n) => n.id === id)!;
        const language = languageOf(node, diagram.hosts);
        return `${languageById(language).label}, ${fileNameOf(node, language)}:\n${generateCode(node, diagram, language)}`;
    });
    return [
        `Diagram, where "at" is [x, y, width, height]:\n${JSON.stringify({ classes, links: diagram.links, notes: diagram.notes, hosts: diagram.hosts.map((h) => ({ name: h.id, language: h.language })) })}`,
        ...code,
    ].join("\n\n");
}
