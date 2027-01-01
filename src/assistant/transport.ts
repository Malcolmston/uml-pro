import { DefaultChatTransport, type UIMessageChunk } from "ai/ui";
import type { ChatMessage } from "./read-tools";
import { batch, type Change } from "./schema";
import { continuation } from "./conversation";

// A single chat turn can span multiple function invocations. Keep the original
// diagram, model and user turn fixed, and expose only one combined Apply button.
export class DiagramTransport extends DefaultChatTransport<ChatMessage> {
    override async sendMessages(options: Parameters<DefaultChatTransport<ChatMessage>["sendMessages"]>[0]) {
        const next = (resume?: string) => super.sendMessages({ ...options, body: { ...options.body, resume } });
        let source = await next();
        let cancelled = false;
        return new ReadableStream<UIMessageChunk>({
            cancel() {
                cancelled = true;
            },
            async start(controller) {
                const changes: Change[] = [];
                let tail = "",
                    lastResume = "",
                    page = 0;
                const stopped = () => cancelled || options.abortSignal?.aborted;
                try {
                    while (!stopped()) {
                        let more = false,
                            finished = false;
                        const reader = source.getReader();
                        while (!stopped()) {
                            const { done, value: part } = await reader.read();
                            if (done || stopped()) break;
                            if (part.type === "start" && page > 0) continue;
                            if (part.type === "finish") {
                                finished = true;
                                more = part.finishReason === "length";
                                continue;
                            }
                            if (part.type === "tool-input-available" && part.toolName === "propose_changes") {
                                changes.push(...batch.parse(part.input).changes);
                                continue;
                            }
                            if (part.type === "text-delta") tail = (tail + part.delta).slice(-6000);
                            if (part.type === "error") {
                                if (!changes.length) {
                                    controller.enqueue(part);
                                    controller.close();
                                    return;
                                }
                                throw Error(part.errorText);
                            }
                            controller.enqueue(part);
                        }
                        reader.releaseLock();
                        if (!stopped() && !finished)
                            throw Error("The connection was interrupted. Retry to complete your request.");
                        if (stopped() || !more) break;
                        const resume = continuation(changes, tail);
                        if (lastResume === resume || changes.length >= 3000)
                            throw Error("Unable to continue the current draft.");
                        lastResume = resume;
                        page++;
                        controller.enqueue({ type: "data-progress", data: "Continuing your request", transient: true });
                        source = await next(resume);
                    }
                    if (!stopped()) {
                        if (changes.length)
                            controller.enqueue({
                                type: "tool-input-available",
                                toolName: "propose_changes",
                                toolCallId: "review-" + crypto.randomUUID(),
                                input: { changes },
                            });
                        controller.enqueue({ type: "finish" });
                    }
                    if (!cancelled) controller.close();
                } catch (e) {
                    if (!stopped() && changes.length) {
                        const id = crypto.randomUUID();
                        controller.enqueue({ type: "text-start", id });
                        controller.enqueue({
                            type: "text-delta",
                            id,
                            delta: "Only part of this diagram is ready. Review the completed changes below.",
                        });
                        controller.enqueue({ type: "text-end", id });
                        controller.enqueue({
                            type: "tool-input-available",
                            toolName: "propose_changes",
                            toolCallId: id,
                            input: { changes },
                        });
                        controller.enqueue({ type: "finish" });
                        controller.close();
                    } else if (!cancelled) controller.error(e);
                }
            },
        });
    }
}
