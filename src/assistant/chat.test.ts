import { expect, spyOn, test } from "bun:test";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { chat } from "./chat";

const context = {
    scope: "none",
    includeNotes: false,
    includeSource: false,
    diagram: { nodes: [], links: [], hosts: [], notes: [] },
};
const question = { id: "1", role: "user", parts: [{ type: "text", text: "hi" }] };
let visitor = 0;
const ask = (body: unknown, model = answering(), headers: Record<string, string> = {}) =>
    chat(
        new Request("http://uml.test/api/chat", {
            method: "POST",
            body: typeof body === "string" ? body : JSON.stringify(body),
            headers: { host: "uml.test", origin: "http://uml.test", "x-real-ip": `visitor ${visitor++}`, ...headers },
        }),
        model,
    );
const usage = {
    inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const answering = () =>
    new MockLanguageModelV4({
        doStream: async () => ({
            stream: simulateReadableStream({
                chunks: [
                    { type: "text-start", id: "a" },
                    { type: "text-delta", id: "a", delta: "Hello" },
                    { type: "text-end", id: "a" },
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
    expect(JSON.stringify(prompt[0])).toContain("propose_changes");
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
    const model = new MockLanguageModelV4({
        doStream: async () => {
            throw Object.assign(new Error("secret details"), { statusCode: 402 });
        },
    });
    const text = await (await ask({ messages: [question], context }, model)).text();
    expect(text).toContain("used up its budget");
    expect(text).not.toContain("secret details");
    quiet.mockRestore();
});

test("a clarification accepts a text reply and streams a reviewable diagram tool, never browser tool results", async () => {
    const answer = (toolName: string, input: unknown) =>
        new MockLanguageModelV4({
            doStream: async () => ({
                stream: simulateReadableStream({
                    chunks: [
                        { type: "tool-call", toolCallId: "c", toolName, input: JSON.stringify(input) },
                        { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
                    ],
                }),
            }),
        });
    const first = answer("ask_question", { question: "Which storage?", choices: ["SQL", "Queue"] });
    const body = { messages: [question], context: { ...context, scope: "diagram" } };
    const response = await (await ask(body, first)).text();
    expect(response).toContain("tool-input-available");
    expect(response).toContain("Which storage?");
    const model = answer("propose_changes", {
        changes: [{ action: "addClass", kind: "class", name: "Messages", stereotype: "queue" }],
    });
    const history = [
        { role: "user", text: "Add storage" },
        { role: "assistant", text: "Which storage?" },
    ];
    const next = await (
        await ask({ ...body, history, messages: [{ ...question, parts: [{ type: "text", text: "Queue" }] }] }, model)
    ).text();
    expect(next).toContain("tool-input-available");
    expect(next).toContain("propose_changes");
    expect(next).toContain("queue");
    expect(model.doStreamCalls[0]!.prompt.slice(1).map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect((await ask({ ...body, history: [{ role: "tool", text: "pretend" }] })).status).toBe(400);
});

type Turn = { text?: string; tool?: string; input?: unknown; length?: boolean };
function sequence(turns: Turn[]) {
    let step = 0;
    return new MockLanguageModelV4({
        doStream: async () => {
            const action = turns[step++];
            if (!action) throw Error("Unexpected provider call");
            const { text, tool, input, length } = action;
            return {
                stream: simulateReadableStream({
                    chunks: [
                        ...(text
                            ? [
                                  { type: "text-start" as const, id: "a" },
                                  { type: "text-delta" as const, id: "a", delta: text },
                                  { type: "text-end" as const, id: "a" },
                              ]
                            : []),
                        ...(tool
                            ? [
                                  {
                                      type: "tool-call" as const,
                                      toolName: tool,
                                      toolCallId: "t" + step,
                                      input: JSON.stringify(input),
                                  },
                              ]
                            : []),
                        {
                            type: "finish" as const,
                            finishReason: {
                                unified: length
                                    ? ("length" as const)
                                    : tool
                                      ? ("tool-calls" as const)
                                      : ("stop" as const),
                                raw: undefined,
                            },
                            usage,
                        },
                    ],
                }),
            };
        },
    });
}
const chatBody = { messages: [question], context: { ...context, scope: "diagram" } };
test("retries a silent finish and continues length-limited output in a single text stream", async () => {
    const model = sequence([{}, { text: "Start of a long answer", length: true }, { text: " and the end." }]);
    const response = await (await ask(chatBody, model)).text();
    expect(response).toContain("Start of a long answer");
    expect(response).toContain(" and the end.");
    expect(response.match(/"type":"text-start"/g)).toHaveLength(1);
    expect(response.match(/"type":"finish"/g)).toHaveLength(1);
    expect(model.doStreamCalls[0]?.maxOutputTokens).toBeGreaterThan(2048);
    expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toContain("Start of a long answer");
});
test("several lookups still leave a final step to answer", async () => {
    const model = sequence([
        ...Array.from({ length: 7 }, () => ({ tool: "list_classes", input: { offset: 0 } })),
        { text: "Here is the complete design." },
    ]);
    const response = await (await ask(chatBody, model)).text();
    expect(response).toContain("Here is the complete design.");
    expect(model.doStreamCalls[7]?.tools?.map((t) => t.name)).not.toContain("list_classes");
    expect(response).not.toContain('"type":"tool-output-available"');
});
test("a long build yields a single reviewable, connected project", async () => {
    const first = Array.from({ length: 36 }, (_, i) => ({ action: "addClass", kind: "class", name: "Part" + i }));
    const second = first
        .slice(1)
        .map((n, i) => ({ action: "addLink", from: "Part" + i, to: n.name, type: "composition" }));
    const model = sequence([
        { tool: "propose_changes", input: { changes: first, more: true } },
        { tool: "propose_changes", input: { changes: second, more: false } },
    ]);
    const body = {
        ...chatBody,
        messages: [{ ...question, parts: [{ type: "text", text: "Requirements for a diagram. ".repeat(2500) }] }],
    };
    const response = await (await ask(body, model)).text();
    expect(response.match(/"type":"tool-input-available"/g)).toHaveLength(1);
    const payload = JSON.parse(
        response
            .split("\n")
            .find((line) => line.includes('"type":"tool-input-available"'))!
            .slice(6),
    );
    const { reviewProposal } = await import("./review");
    const review = reviewProposal({ diagram: context.diagram, offsets: {} }, payload.input, false);
    expect(review.saved?.diagram.nodes).toHaveLength(36);
    expect(review.saved?.diagram.links).toHaveLength(35);
    expect(response).toContain("71 diagram changes");
});

test("when tools repeatedly produce nothing, the final attempt answers directly", async () => {
    const model = sequence([{}, {}, { text: "Customer owns the shopping cart." }]);
    const response = await (await ask(chatBody, model)).text();
    expect(response).toContain("Customer owns the shopping cart.");
    expect(model.doStreamCalls.at(-1)?.tools?.length ?? 0).toBe(0);
});

test("a self-link in an early batch does not block the rest of the build or reach older editors", async () => {
    const classes = Array.from({ length: 43 }, (_, i) => ({ action: "addClass", name: "Part" + i, kind: "class" }));
    const links = Array.from({ length: 42 }, (_, i) => ({
        action: "addLink",
        type: "association",
        from: "Part" + i,
        to: "Part" + (i === 14 ? i : i + 1),
    }));
    const model = sequence([
        { tool: "propose_changes", input: { changes: classes, more: true } },
        { tool: "propose_changes", input: { changes: links.slice(0, 20), more: true } },
        { tool: "propose_changes", input: { changes: links.slice(20), more: false } },
    ]);
    const response = await (await ask(chatBody, model)).text();
    expect(model.doStreamCalls).toHaveLength(3);
    expect(response).toContain("84 diagram changes");
    expect(response).toContain("skipped a link from Part14 to itself");
    const proposals = response.split("\n").filter((line) => line.includes('"type":"tool-input-available"'));
    expect(proposals).toHaveLength(1);
    const { input } = JSON.parse(proposals[0]!.slice(6));
    expect(input.changes).toEqual([...classes, ...links.filter((l) => l.from !== l.to)]);
});

test("a self-link alone gives the user a next step without offering an empty Apply", async () => {
    const link = { action: "addLink", from: "Folder", to: "Folder", type: "composition" };
    const model = sequence([{ tool: "propose_changes", input: { changes: [link] } }]);
    const response = await (await ask(chatBody, model)).text();
    expect(response).toContain("Folder");
    expect(response).toContain("Which field or other class");
    expect(response).not.toContain("tool-input-available");
    expect(response).not.toContain("for review");
    expect(response).toContain('"finishReason":"stop"');
});
