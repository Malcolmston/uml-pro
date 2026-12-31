import { expect, test } from "bun:test";
import { modelFamily, eligible, preferredModel } from "./selection";
import { parseModels } from "./models";
test("interactive models use real families and shared defaults by plan", () => {
    const options = parseModels(
        [
            "google/gemma-4",
            "google/gemini-4",
            "anthropic/claude-sonnet-5.6",
            "anthropic/claude-sonnet-5.10",
            "anthropic/claude-sonnet-5.10-batch",
            "openai/gpt-5.4-nano",
        ].map((id) => ({
            id,
            type: "language",
            tags: ["tool-use", "reasoning"],
            context_window: 12345,
            pricing: { input: 0.0000001, output: 0.000001 },
        })),
    );
    expect(options).toHaveLength(5);
    expect(options[0]?.reasoning).toBe(true);
    expect(options[0]?.contextWindow).toBe(12345);
    expect(modelFamily("google/gemma-4")).toBe("Gemma");
    expect(modelFamily("google/gemini-4")).toBe("Gemini");
    expect(modelFamily("openai/gpt-5-codex")).toBe("Codex");
    expect(eligible(options[0]!, 0)).toBe(false);
    expect(preferredModel(options, 20)?.id).toBe("anthropic/claude-sonnet-5.10");
    expect(preferredModel(options, 0)?.id).toBe("openai/gpt-5.4-nano");
});
