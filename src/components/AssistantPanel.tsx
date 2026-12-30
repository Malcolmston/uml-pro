import { useChat } from "@ai-sdk/react";
import { faSparkles, faTrash, faXmark } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls } from "ai/ui";
import { useEffect, useRef, useState } from "react";
import { QUICK_ACTIONS } from "@/assistant/actions";
import { applyChanges } from "@/assistant/changes";
import { contextOf } from "@/assistant/context";
import type { Change, ChatMessage } from "@/assistant/schema";
import type { Saved } from "@/lib/saved";
import { ChatText } from "./ChatText";
import { MentionInput } from "./MentionInput";
import { ProposalCard } from "./ProposalCard";
import { Button } from "./ui/button";

const MAX_ROUNDS = 6; // proposals the assistant can make for one question

const textOf = (m?: ChatMessage) => (m?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join("");
const list = (title: string, items: string[]) => items.length > 0 && <p><span className="font-medium">{title}:</span> {items.join(", ")}</p>;

type Props = { saved: Saved; isOpen: boolean; onChange: (next: Saved) => void; onClose: () => void };

export function AssistantPanel({ saved, isOpen, onChange, onClose }: Props) {
    // the diagram as it is when a question is sent, not when the chat was opened
    const latest = useRef(saved);
    useEffect(() => { latest.current = saved; });
    const [transport] = useState(() => new DefaultChatTransport<ChatMessage>({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages }) => {
            const question = textOf(messages.findLast((m) => m.role === "user"));
            return { body: { messages, context: contextOf(latest.current, question) } };
        },
    }));
    const { messages, sendMessage, setMessages, addToolOutput, regenerate, status, stop, error } = useChat<ChatMessage>({
        transport,
        // carries on after an answer to a proposal, but not forever
        sendAutomaticallyWhen: (chat) => lastAssistantMessageIsCompleteWithToolCalls(chat)
            && chat.messages.at(-1)!.parts.filter((p) => p.type === "tool-propose_changes").length < MAX_ROUNDS,
    });
    const isBusy = status === "submitted" || status === "streaming";
    const classes = saved.diagram.nodes.map((n) => n.id);
    const isEmpty = !classes.length;

    const end = useRef<HTMLDivElement>(null);
    useEffect(() => end.current?.scrollIntoView({ block: "end" }), [messages, status, isOpen]);

    const answer = (toolCallId: string, changes: Change[], allowed: Change[]) => {
        const all = applyChanges(latest.current, changes).steps;
        const { saved: next, steps } = applyChanges(latest.current, allowed);
        if (steps.some((s) => !s.error)) {
            latest.current = next; // the chat can go on before the editor has drawn it
            onChange(next);
        }
        void addToolOutput({
            tool: "propose_changes", toolCallId,
            output: {
                applied: steps.filter((s) => !s.error).map((s) => s.title),
                turnedDown: all.filter((_, i) => !allowed.includes(changes[i]!)).map((s) => s.title),
                failed: steps.filter((s) => s.error).map((s) => `${s.title}: ${s.error}`),
            },
        });
    };

    return (
        <aside aria-label="AI assistant" hidden={!isOpen}
            className="fixed inset-0 z-20 flex flex-col bg-background sm:static sm:w-96 sm:shrink-0 sm:border-l [&[hidden]]:hidden">
            <header className="flex items-center gap-2 border-b px-3 py-2">
                <FontAwesomeIcon icon={faSparkles} className="text-violet-600" />
                <h2 className="mr-auto font-semibold">AI assistant</h2>
                <Button size="icon-sm" variant="ghost" aria-label="Clear chat" title="Clear chat" disabled={!messages.length}
                    onClick={() => { void stop(); setMessages([]); }}><FontAwesomeIcon icon={faTrash} /></Button>
                <Button size="icon-sm" variant="ghost" aria-label="Close assistant" title="Close" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></Button>
            </header>

            <div role="log" aria-label="Chat" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
                {!messages.length && (
                    <p className="text-sm leading-6 text-muted-foreground">
                        {isEmpty ? "Tell me what you want to build, and I'll draw a first version." : "Ask about your diagram, or tell me what to change. Type @ to point at a class."}
                        {" "}Nothing changes until you allow it. Your diagram is sent to an AI model when you ask something.
                    </p>
                )}
                {messages.map((m, at) => m.role === "user" ? (
                    <div key={m.id} className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-violet-100 px-3 py-1.5"><ChatText text={m.metadata?.label ?? textOf(m)} classes={classes} /></div>
                ) : (
                    <div key={m.id} className="grid gap-3">
                        {m.parts.map((p, i) => {
                            if (p.type === "text") return <ChatText key={i} text={p.text} classes={classes} />;
                            if (p.type !== "tool-propose_changes") return null;
                            if (p.state === "output-available") return (
                                <div key={i} className="grid gap-1 rounded-lg border bg-muted/50 px-3 py-2 text-xs leading-5">
                                    {list("Done", p.output.applied)}{list("Not allowed", p.output.turnedDown)}{list("Didn't work", p.output.failed)}
                                </div>
                            );
                            const isWaiting = p.state === "input-available" && at === messages.length - 1;
                            if (isWaiting && !isBusy) return <ProposalCard key={i} changes={p.input.changes} saved={saved} onAnswer={(allowed) => answer(p.toolCallId, p.input.changes, allowed)} />;
                            return <p key={i} className="text-xs text-muted-foreground">{at === messages.length - 1 && isBusy ? "Preparing changes" : "These changes were not made."}</p>;
                        })}
                    </div>
                ))}
                {status === "submitted" && <p role="status" className="animate-pulse text-sm text-muted-foreground">Thinking</p>}
                {error && (
                    <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                        {error.message || "The assistant couldn't answer."}
                        <Button size="sm" variant="outline" onClick={() => void regenerate()}>Try again</Button>
                    </div>
                )}
                <div ref={end} />
            </div>

            <div role="group" aria-label="Quick actions" className="flex flex-wrap gap-1.5 border-t p-3 pb-0">
                {QUICK_ACTIONS.map((a) => (
                    <button key={a.label} type="button" disabled={isBusy || isEmpty} onClick={() => void sendMessage({ text: a.prompt, metadata: { label: a.label } })}
                        className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
                        <FontAwesomeIcon icon={a.icon} style={{ color: a.color }} /> {a.label}
                    </button>
                ))}
            </div>
            <MentionInput classes={classes} isBusy={isBusy} onSend={(text) => void sendMessage({ text })} onStop={() => void stop()} />
        </aside>
    );
}
