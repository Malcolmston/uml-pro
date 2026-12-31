import { expect, spyOn, test } from "bun:test";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { chat } from "./chat";

const context = {scope:"none",includeNotes:false,includeSource:false,diagram:{nodes:[],links:[],hosts:[],notes:[]}};
const question = { id: "1", role: "user", parts: [{ type: "text", text: "hi" }] };
let visitor = 0;
const ask = (body: unknown, model = answering(), headers: Record<string, string> = {}) =>
    chat(new Request("http://uml.test/api/chat", {
        method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
        headers: { host: "uml.test", origin: "http://uml.test", "x-real-ip": `visitor ${visitor++}`, ...headers },
    }), model);
const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } };
const answering = () => new MockLanguageModelV4({
    doStream: async () => ({
        stream: simulateReadableStream({
            chunks: [
                { type: "text-start", id: "a" }, { type: "text-delta", id: "a", delta: "Hello" }, { type: "text-end", id: "a" },
                { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage },
            ],
        }),
    }),
});

test("answers, with the diagram in front of the question", async () => {
    const model = answering();
    const res = await ask({ messages: [question], context }, model);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Hello");
    const { prompt } = model.doStreamCalls[0]!;
    expect(prompt[0]!.role).toBe("system");
    expect(JSON.stringify(prompt[0])).toContain("read-only");
});

test("turns away other sites, system messages, nonsense and floods", async () => {
    const body = { messages: [question], context };
    expect((await ask(body, undefined, { origin: "https://evil.test" })).status).toBe(403);
    expect((await ask({ messages: [{ ...question, role: "system" }], context })).status).toBe(400);
    expect((await ask("{nope")).status).toBe(400);
    expect((await ask({ messages: [question], context: "x".repeat(500_000) })).status).toBe(413);
    const statuses = [];
    for (let i = 0; i < 17; i++) statuses.push((await ask(body, undefined, { "x-real-ip": "flood" })).status);
    expect(statuses.filter((s) => s === 429).length).toBe(2);
});

test("explains a used-up budget without the details", async () => {
    const quiet = spyOn(console, "error").mockImplementation(() => {});
    const model = new MockLanguageModelV4({ doStream: async () => { throw Object.assign(new Error("secret details"), { statusCode: 402 }); } });
    const text = await (await ask({ messages: [question], context }, model)).text();
    expect(text).toContain("used up its budget");
    expect(text).not.toContain("secret details");
    quiet.mockRestore();
});
