import { createUIMessageStreamResponse, streamText, stepCountIs, toUIMessageStream, type LanguageModel } from "ai";
import { reserve, settle } from "../billing/store";
import { z } from "zod";
import instructions from "./prompts/instructions.md" with { type: "text" };
import readInstructions from "./prompts/read-tools.md" with { type: "text" };
import proposalInstructions from "./prompts/propose.md" with { type: "text" };
import { assistantTools } from "./read-tools";
import { Snapshot, restrictSnapshot } from "./scope";

const MODEL = process.env.AI_GATEWAY_MODEL ?? "anthropic/claude-sonnet-5.6";
const MAX_SIZE = 48_000; // characters in a request
const PER_MINUTE = 15; // requests from one address

const Body = z
    .object({
        messages: z
            .array(
                z.object({
                    role: z.literal("user"),
                    parts: z
                        .array(z.object({ type: z.literal("text"), text: z.string().max(6000) }).strict())
                        .min(1)
                        .max(8),
                }),
            )
            .length(1),
        context: Snapshot,
        history: z
            .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(6000) }).strict())
            .max(10)
            .optional(),
        model: z.string().max(200).optional(),
    })
    .strict();

const refuse = (status: number, message: string) =>
    new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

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
    return (
        !!origin &&
        URL.canParse(origin) &&
        new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))
    );
};

function explain(error: unknown): string {
    console.error("assistant:", error);
    const { statusCode, lastError } = (error ?? {}) as { statusCode?: number; lastError?: { statusCode?: number } };
    switch (statusCode ?? lastError?.statusCode) {
        case 401:
        case 403:
            return "The assistant isn't set up yet.";
        case 402:
            return "The assistant has used up its budget. Try again later.";
        case 429:
            return "The assistant is busy. Try again in a minute.";
        default:
            return "The assistant couldn't answer. Try again.";
    }
}

export async function chat(req: Request, model: LanguageModel = MODEL, accountId?: string): Promise<Response> {
    if (!isOurPage(req)) return refuse(403, "This only works from UML Pro.");
    if (isTooFast(req.headers.get("x-real-ip") ?? ""))
        return refuse(429, "That's a lot of questions. Try again in a minute.");

    const reader = req.body?.getReader();
    if (!reader) return refuse(400, "Message body required.");
    const decoder = new TextDecoder();
    let text = "",
        bytes = 0;
    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_SIZE) {
            await reader.cancel();
            return refuse(413, "This diagram or chat is too large. Hide some elements or clear the chat.");
        }
        text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch {
        /* refused below */
    }
    const body = Body.safeParse(json);
    if (!body.success || body.data.messages.at(-1)?.role !== "user")
        return refuse(400, "The assistant couldn't read that. Start a new chat.");
    const question = body.data.messages
        .at(-1)!
        .parts.map((p) => p.text)
        .join("\n");
    const snapshot = restrictSnapshot(body.data.context, question);
    const tools = assistantTools(snapshot);
    let usageId: string | undefined;
    let totalCost = 0,
        unknownCost = false,
        finishedSteps = 0;
    if (accountId) {
        try {
            const booking = await reserve(accountId, body.data.model, bytes);
            if ("error" in booking) return refuse(booking.status ?? 503, booking.error ?? "AI credits unavailable");
            usageId = booking.usageId;
            model = booking.model.id;
        } catch {
            return refuse(503, "AI credits are temporarily unavailable.");
        }
    }
    const result = streamText({
        model,
        instructions: [
            instructions,
            readInstructions,
            proposalInstructions,
            `Current diagram: ${snapshot.diagram.nodes.length} shared elements, ${snapshot.diagram.links.length} relationships. Notes: ${snapshot.includeNotes ? "enabled" : "off"}. Generated source: ${snapshot.includeSource ? "enabled" : "off"}.`,
        ].join("\n\n"),
        tools,
        // Browser-supplied historical tool results are never accepted.
        messages: [
            ...(body.data.history ?? []).map((m) => ({ role: m.role, content: m.text })),
            { role: "user", content: question },
        ],
        stopWhen: stepCountIs(4),
        maxRetries: 0,
        maxOutputTokens: 2048,
        timeout: 110_000,
        abortSignal: req.signal,
        onStepFinish: (step) => {
            if (!usageId) return;
            finishedSteps++;
            const raw = step.providerMetadata?.gateway?.cost;
            const cost = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
            if (!Number.isFinite(cost) || cost < 0) unknownCost = true;
            else totalCost += Math.ceil(cost * 1_000_000);
        },
        onFinish: async () => {
            // On interrupted streams or missing provider metering preserve the hold for reconciliation.
            if (usageId && finishedSteps > 0 && !unknownCost) {
                try {
                    await settle(usageId, totalCost);
                } catch {
                    console.error("Credit settlement failed");
                }
            }
        },
    });
    return createUIMessageStreamResponse({
        stream: toUIMessageStream({ stream: result.stream, tools, onError: explain, redactToolErrors: false }),
    });
}
