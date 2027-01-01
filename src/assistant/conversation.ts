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
    let remaining = 48_000;
    for (const m of messages.slice(0, current).reverse()) {
        if (m.role === "system") continue;
        const full = textOf(m);
        const text = full.length > 12000 ? full.slice(0, 6000) + "…" + full.slice(-5999) : full;
        if (!text) continue;
        remaining -= new TextEncoder().encode(text).length;
        if (remaining < 0 || history.length === 24) break;
        history.unshift({ role: m.role, text });
    }
    return { history, messages: [{ role: "user", parts: [{ type: "text", text: textOf(messages[current]!) }] }] };
}

// Only a compact text recap crosses a continuation boundary. Never accept
// prior operations from a client as executable tool calls.
export function continuation(changes: import("./schema").Change[], text: string) {
    const staged = changes.map((c) =>
        "from" in c
            ? [c.action, c.from, c.type, c.to]
            : "name" in c
              ? [c.action, c.name]
              : [c.action, "id" in c ? c.id : c.text.slice(0, 64)],
    );
    return JSON.stringify({ tail: text.slice(-6000), staged }).slice(-96000);
}
