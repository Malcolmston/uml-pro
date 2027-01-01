import { z } from "zod";
import type { ChatMessage } from "./read-tools";
import type { Change, clarification } from "./schema";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const chatIdentity = z
    .object({
        project: z.uuid(),
        thread: z.uuid(),
        turn: z.uuid(),
        scope: digest,
        base: digest,
    })
    .strict();
export type ChatIdentity = z.infer<typeof chatIdentity>;
export type ChatSummary = { id: string; title: string; updated: string; turns: number };
export type SavedTurn = {
    id: string;
    prompt: string;
    answer: string;
    changes: Change[];
    question: z.infer<typeof clarification> | null;
    scope: string;
    base: string;
    complete: boolean;
};

// Hash locally so no hidden class names, source previews or offsets are added to a request.
// PostgreSQL jsonb may reorder object keys when a saved diagram is loaded again.
export async function fingerprint(value: unknown) {
    const json = JSON.stringify(value, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(
                  Object.keys(v)
                      .sort()
                      .map((k) => [k, v[k]]),
              )
            : v,
    );
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function restoreChat(turns: SavedTurn[], scope: string, base: string) {
    const messages: ChatMessage[] = [];
    const readOnly = turns.some((t) => t.scope !== scope);
    for (const turn of turns) {
        messages.push({ id: turn.id, role: "user", parts: [{ type: "text", text: turn.prompt }] });
        const parts: ChatMessage["parts"] = [];
        if (turn.answer) parts.push({ type: "text", text: turn.answer });
        const active = turn === turns.at(-1) && !readOnly && turn.complete;
        if (turn.changes.length) {
            if (active && turn.base === base)
                parts.push({
                    type: "tool-propose_changes",
                    state: "input-available",
                    toolCallId: turn.id,
                    input: { changes: turn.changes },
                });
            else
                parts.push({
                    type: "text",
                    text:
                        "Saved proposal · " +
                        turn.changes.length +
                        (turn.changes.length === 1 ? " diagram change" : " diagram changes") +
                        (active ? ". The diagram has changed since this draft." : ""),
                });
        }
        if (turn.question) {
            if (active)
                parts.push({
                    type: "tool-ask_question",
                    state: "input-available",
                    toolCallId: "ask-" + turn.id,
                    input: turn.question,
                });
            else
                parts.push({
                    type: "text",
                    text: [turn.question.question, ...(turn.question.choices ?? [])].join("\n"),
                });
        }
        if (!turn.complete) parts.push({ type: "text", text: "This response was interrupted." });
        messages.push({ id: "answer-" + turn.id, role: "assistant", parts, metadata: { interrupted: !turn.complete } });
    }
    return { messages, readOnly };
}
