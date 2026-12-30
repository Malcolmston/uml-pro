import { convertToModelMessages, createUIMessageStreamResponse, safeValidateUIMessages, streamText, toUIMessageStream, type LanguageModel } from "ai";
import { z } from "zod";
import instructions from "./prompts/instructions.md" with { type: "text" };
import { tools, type ChatMessage } from "./schema";

const MODEL = process.env.AI_GATEWAY_MODEL ?? "anthropic/claude-sonnet-5.6";
const MAX_SIZE = 400_000; // characters in a request
const PER_MINUTE = 15; // requests from one address

const Body = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]) }).loose()).min(1).max(80), context: z.string() });

const refuse = (status: number, message: string) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

// each server counts for itself, so this slows down abuse; the budget in AI Gateway is what limits the cost
const recent = new Map<string, number[]>();
function isTooFast(address: string) {
    const now = Date.now();
    if (recent.size > 5000) recent.clear();
    const times = (recent.get(address) ?? []).filter((t) => now - t < 60_000);
    recent.set(address, [...times, now]);
    return times.length >= PER_MINUTE;
}

const isOurPage = (req: Request) => {
    const origin = req.headers.get("origin");
    return !!origin && URL.canParse(origin) && new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
};

function explain(error: unknown): string {
    console.error("assistant:", error);
    const { statusCode, lastError } = (error ?? {}) as { statusCode?: number; lastError?: { statusCode?: number } };
    switch (statusCode ?? lastError?.statusCode) {
        case 401: case 403: return "The assistant isn't set up yet.";
        case 402: return "The assistant has used up its budget. Try again later.";
        case 429: return "The assistant is busy. Try again in a minute.";
        default: return "The assistant couldn't answer. Try again.";
    }
}

export async function chat(req: Request, model: LanguageModel = MODEL): Promise<Response> {
    if (!isOurPage(req)) return refuse(403, "This only works from UML Pro.");
    if (isTooFast(req.headers.get("x-real-ip") ?? "")) return refuse(429, "That's a lot of questions. Try again in a minute.");

    const text = await req.text();
    if (text.length > MAX_SIZE) return refuse(413, "This diagram or chat is too large for the assistant. Start a new chat, or use a smaller diagram.");
    let json: unknown;
    try { json = JSON.parse(text); } catch { /* refused below */ }
    const body = Body.safeParse(json);
    const checked = body.success && await safeValidateUIMessages<ChatMessage>({ messages: body.data.messages, tools });
    if (!body.success || !checked || !checked.success) return refuse(400, "The assistant couldn't read that. Start a new chat.");

    const result = streamText({
        model, instructions, tools,
        messages: [
            { role: "user", content: body.data.context },
            // a proposal that was never answered is left out
            ...await convertToModelMessages(checked.data, { tools, ignoreIncompleteToolCalls: true }),
        ],
        reasoning: "low",
        maxOutputTokens: 12_000,
        timeout: 110_000,
        abortSignal: req.signal,
    });
    return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream, tools, onError: explain, redactToolErrors: false }) });
}
