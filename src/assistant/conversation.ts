import type { ChatMessage } from "./read-tools";

export const textOf = (m: ChatMessage) =>
    m.parts
        .map((p) => {
            if (p.type === "text") return p.text;
            if (p.type === "tool-ask_question" && p.state === "input-available")
                return [p.input.question, ...(p.input.choices ?? [])].join("\n");
            return "";
        })
        .join("")
        .trim();

// Send only bounded text, never provider metadata, lookups or unapplied edits.
export function conversation(messages: ChatMessage[]) {
    const current = messages.findLastIndex((m) => m.role === "user");
    const history = [];
    let remaining = 12_000;
    for (const m of messages.slice(0, current).reverse()) {
        if (m.role === "system") continue;
        const text = textOf(m).slice(0, 6000);
        if (!text) continue;
        remaining -= new TextEncoder().encode(text).length;
        if (remaining < 0 || history.length === 10) break;
        history.unshift({ role: m.role, text });
    }
    return { history, messages: [{ role: "user", parts: [{ type: "text", text: textOf(messages[current]!) }] }] };
}
