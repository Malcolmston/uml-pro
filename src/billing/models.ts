import { eligible } from "./selection";
import { z } from "zod";
import type { ModelOption, Plan } from "./plans";
const price = z.coerce.number().finite().nonnegative();
const row = z.object({
    id: z.string(),
    name: z.string().optional(),
    type: z.literal("language"),
    tags: z.array(z.string()),
    pricing: z.object({ input: price, output: price, cache_creation_input: price.optional() }),
    context_window: z.number().nullish(),
    max_tokens: z.number().nullish(),
});
let cache: { expires: number; models: ModelOption[] } | undefined;
export function parseModels(data: unknown): ModelOption[] {
    if (!Array.isArray(data)) throw new Error("Invalid model catalog");
    return data
        .flatMap((item) => {
            const r = row.safeParse(item);
            if (
                !r.success ||
                r.data.id.endsWith("-batch") ||
                !r.data.tags.includes("tool-use") ||
                (r.data.max_tokens ?? 2048) < 2048 ||
                r.data.pricing.output <= 0 ||
                r.data.pricing.input <= 0
            )
                return [];
            const { id, name, pricing } = r.data;
            return [
                {
                    id,
                    name: name ?? id,
                    contextWindow: r.data.context_window ?? undefined,
                    maxOutput: r.data.max_tokens ?? undefined,
                    reasoning: r.data.tags.includes("reasoning"),
                    input: pricing.input,
                    output: pricing.output,
                    cacheWrite: Math.max(pricing.input, pricing.cache_creation_input ?? pricing.input),
                },
            ];
        })
        .sort((a, b) => a.id.localeCompare(b.id));
}
export async function modelsFor(plan: Plan) {
    if (!cache || cache.expires < Date.now()) {
        const response = await fetch("https://ai-gateway.vercel.sh/v1/models", { signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error("Model catalog unavailable");
        const { data } = (await response.json()) as { data: unknown };
        cache = { expires: Date.now() + 300_000, models: parseModels(data) };
    }
    return cache.models.filter((m) => eligible(m, plan));
}
// Each provider step is covered separately. This includes the tool schemas and
// instructions, plus any earlier results in this step's actual prompt.
export const MAX_OUTPUT = 16_384;
export const outputLimit = (m: ModelOption) =>
    Math.min(MAX_OUTPUT, m.maxOutput ?? MAX_OUTPUT, Math.max(2048, Math.floor((m.contextWindow ?? 65536) / 2)));
export const estimateHold = (m: ModelOption, promptBytes: number, output = outputLimit(m)) =>
    Math.max(1, Math.ceil(((promptBytes + 24_000) * m.cacheWrite + output * m.output) * 1_000_000));
