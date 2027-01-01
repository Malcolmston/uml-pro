import { expect, test } from "bun:test";
import { DiagramTransport } from "./transport";
import { readUIMessageStream } from "ai";

test("continues across server deadlines with one chat message and one review", async () => {
    const requests: unknown[] = [];
    const transport = new DiagramTransport({
        fetch: Object.assign(
            async (_: RequestInfo | URL, init?: RequestInit) => {
                requests.push(JSON.parse(String(init?.body)));
                const first = requests.length === 1;
                if (requests.length > 2) throw Error("unexpected loop");
                const chunks = [
                    { type: "start", messageId: crypto.randomUUID() },
                    { type: "text-start", id: "answer" },
                    { type: "text-delta", id: "answer", delta: first ? "Drafting" : " finished." },
                    { type: "text-end", id: "answer" },
                    {
                        type: "tool-input-available",
                        toolName: "propose_changes",
                        toolCallId: crypto.randomUUID(),
                        input: {
                            changes: [
                                {
                                    action: "addClass",
                                    kind: "class",
                                    name: first ? "Customer" : "Order",
                                    tags: ["internal-draft"],
                                },
                            ],
                        },
                    },
                    { type: "finish", finishReason: first ? "length" : "stop" },
                ];
                return new Response(
                    chunks.map((c) => "data: " + JSON.stringify(c) + "\n\n").join("") + "data: [DONE]\n\n",
                    { headers: { "content-type": "text/event-stream" } },
                );
            },
            { preconnect: fetch.preconnect },
        ),
    });
    const stream = await transport.sendMessages({
        trigger: "submit-message",
        messages: [],
        abortSignal: undefined,
        chatId: "test",
        messageId: undefined,
    });
    let last;
    for await (const message of readUIMessageStream({ stream })) last = message;
    expect(requests).toHaveLength(2);
    expect(JSON.stringify(requests[1])).toContain("Customer");
    expect(JSON.stringify(requests[1])).not.toContain("internal-draft");
    expect(
        last?.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
            .join(""),
    ).toBe("Drafting finished.");
    const proposals = last?.parts.filter((p) => p.type === "tool-propose_changes");
    expect(proposals).toHaveLength(1);
    expect(JSON.stringify(proposals)).toContain("Customer");
    expect(JSON.stringify(proposals)).toContain("Order");
});
