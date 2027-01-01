import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import { fileNameOf, generateCode } from "@/lib/languages";
import { clarification, batch } from "./schema";
import { layout } from "@/lib/layout";
import type { Snapshot } from "./scope";

const name = z.string().min(1).max(256);
const page = z.object({ offset: z.number().int().min(0).max(1500).default(0) }).strict();
const languages = z.enum([
    "java",
    "kotlin",
    "typescript",
    "javascript",
    "python",
    "csharp",
    "cpp",
    "go",
    "rust",
    "swift",
    "php",
    "ruby",
]);
export const MAX_TOOL_BYTES = 64_000;
export function makeReadTools(snapshot: Snapshot) {
    let bytes = MAX_TOOL_BYTES,
        calls = 0;
    const { diagram } = snapshot;
    const result = (data: unknown) => {
        if (++calls > 64) return { error: "Tool call limit reached." };
        const json = JSON.stringify(data);
        const size = new TextEncoder().encode(json).length;
        if (size > 24_000 || size > bytes)
            return { error: "Result is too large for this request. Try a smaller lookup." };
        bytes -= size;
        return data;
    };
    return {
        list_classes: tool({
            description: "List at most 40 shared classes (names and kinds). No access to unshared classes.",
            inputSchema: page,
            execute: async ({ offset }) =>
                result({
                    total: diagram.nodes.length,
                    items: diagram.nodes.slice(offset, offset + 40).map(({ id, kind }) => ({ id, kind })),
                }),
        }),
        inspect_layout: tool({
            description:
                "Get the default canvas bounds of visible classes for layout planning, before manual dragging.",
            inputSchema: page,
            execute: async ({ offset }) =>
                result(
                    layout(diagram, {}, {}, 0)
                        .boxes.slice(offset, offset + 40)
                        .map(({ node, x, y, width, height }) => ({ name: node.id, x, y, width, height })),
                ),
        }),
        inspect_class: tool({
            description: "Read member definitions of one shared class by its exact name.",
            inputSchema: z.object({ name }).strict(),
            execute: async ({ name }) =>
                result(diagram.nodes.find((n) => n.id === name) ?? { error: "Class is not shared." }),
        }),
        list_relationships: tool({
            description: "List links whose two endpoints are both shared.",
            inputSchema: page,
            execute: async ({ offset }) =>
                result({ total: diagram.links.length, items: diagram.links.slice(offset, offset + 40) }),
        }),
        list_notes: tool({
            description: "Read explicitly shared diagram notes.",
            inputSchema: page,
            execute: async ({ offset }) =>
                result(
                    snapshot.includeNotes
                        ? { total: diagram.notes.length, items: diagram.notes.slice(offset, offset + 20) }
                        : { error: "Note access is disabled." },
                ),
        }),
        get_generated_code: tool({
            description: "Get a read-only code preview for one shared class. Never writes or executes code.",
            inputSchema: z.object({ name, language: languages }).strict(),
            execute: async ({ name, language }) => {
                if (!snapshot.includeSource) return result({ error: "Source-preview access is disabled." });
                const node = diagram.nodes.find((n) => n.id === name);
                if (!node) return result({ error: "Class is not shared." });
                try {
                    return result({
                        file: fileNameOf(node, language),
                        code: generateCode(node, diagram, language),
                        scope: snapshot.scope,
                    });
                } catch {
                    return result({ error: "Cannot generate source from the shared diagram subset." });
                }
            },
        }),
    };
}
// No execute handler for these two tools. Only the editor can present a
// question or apply a reviewed batch, and neither tool can access a filesystem.
export function assistantTools(snapshot: Snapshot) {
    return {
        ...makeReadTools(snapshot),
        ask_question: tool({
            description: "Ask one clarifying question and optionally offer short answer choices. Wait for the user.",
            inputSchema: clarification,
            strict: false,
        }),
        propose_changes: tool({
            description:
                "Propose ordered UML edits for user review. For large designs set more=true to continue with the next batch. Use a stereotype for custom elements.",
            inputSchema: batch,
            strict: false,
        }),
    };
}
export type ChatMessage = UIMessage<
    { label?: string; interrupted?:boolean },
    { progress: string },
    InferUITools<ReturnType<typeof assistantTools>>
>;
