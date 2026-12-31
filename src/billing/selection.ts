import type { ModelOption, Plan } from "./plans";

// Group by model family, including providers with multiple unrelated families.
const families = [
    "Claude",
    "GPT",
    "Gemini",
    "Gemma",
    "Grok",
    "DeepSeek",
    "Llama",
    "Muse",
    "Qwen",
    "Kimi",
    "Mistral",
    "Ministral",
    "Nova",
    "GLM",
    "MiniMax",
    "Nemotron",
    "MiMo",
    "Solar",
];
export function modelFamily(id: string) {
    const [provider, slug = ""] = id.split("/");
    if (slug.includes("codex")) return "Codex";
    return families.find((f) => slug.startsWith(f.toLowerCase())) ?? provider!;
}

export function eligible(model: ModelOption, plan: Plan) {
    return plan > 0 || (modelFamily(model.id) !== "Claude" && model.input <= 0.0000005 && model.output <= 0.000002);
}

export function preferredModel(models: ModelOption[], plan: Plan) {
    const available = models.filter((m) => eligible(m, plan));
    const sonnet = available
        .filter((m) => /^anthropic\/claude-sonnet-\d+(\.\d+)*$/.test(m.id))
        .sort((a, b) => b.id.localeCompare(a.id, "en", { numeric: true }))[0];
    return (
        sonnet ??
        available.find((m) => m.id.startsWith("anthropic/claude-")) ??
        available.find((m) => m.id === "openai/gpt-5.4-nano") ??
        available[0]
    );
}
