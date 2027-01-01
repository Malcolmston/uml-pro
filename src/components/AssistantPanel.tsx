import { useChat } from "@ai-sdk/react";
import { faSparkles, faTrash, faXmark, faExpand, faCompress } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DiagramTransport } from "@/assistant/transport";
import { useEffect, useRef, useState } from "react";
import { AssistantWelcome } from "./AssistantWelcome";
import { contextOf } from "@/assistant/context";
import { conversation, textOf } from "@/assistant/conversation";
import type { ChatMessage } from "@/assistant/read-tools";
import { usd, type BillingStatus } from "@/billing/plans";
import { preferredModel } from "@/billing/selection";
import type { Saved } from "@/lib/saved";
import { ChatText } from "./ChatText";
import { DiagramProposal } from "./DiagramProposal";
import { MentionInput } from "./MentionInput";
import { ModelPicker } from "./ModelPicker";
import { Button } from "./ui/button";

type Props = { saved: Saved; isOpen: boolean; onClose: () => void; onApply: (next: Saved) => void };

export function AssistantPanel(props: Props) {
    const [expanded, setExpanded] = useState(false);
    const [extras, setExtras] = useState(false);
    const [billing, setBilling] = useState<BillingStatus>();
    const [chosen, setChosen] = useState("");
    const [failed, setFailed] = useState(false);
    const request = useRef(0);
    const refresh = async () => {
        const id = ++request.current;
        setFailed(false);
        try {
            const r = await fetch("/api/billing", { cache: "no-store" });
            if (!r.ok) throw Error();
            const info: BillingStatus = await r.json();
            if (id === request.current) setBilling(info);
        } catch {
            if (id === request.current) {
                setFailed(true);
                setBilling(undefined);
            }
        }
    };
    useEffect(() => {
        if (props.isOpen) void refresh();
    }, [props.isOpen]);
    const model =
        billing?.models.find((m) => m.id === chosen) ?? (billing && preferredModel(billing.models, billing.plan));
    const { nodes, links, notes } = props.saved.diagram;
    const hidden = [
        nodes.filter((n) => n.hiddenFromAI).map((n) => n.id),
        links.filter((l) => l.hiddenFromAI).map((l) => [l.from, l.to, l.type]),
        notes?.filter((n) => n.hiddenFromAI).map((n) => n.id) ?? [],
    ];
    const count = hidden.reduce((total, items) => total + items.length, 0);
    return (
        <aside
            aria-label="AI assistant"
            hidden={!props.isOpen}
            data-expanded={expanded}
            className="editor-assistant flex flex-col bg-background [&[hidden]]:hidden"
        >
            {/* Reset both the transcript and draft when access changes, even with a request in flight. */}
            <Conversation
                key={JSON.stringify([extras, hidden])}
                {...props}
                {...{ billing, failed, refresh, model, setChosen, extras, setExtras, count, expanded, setExpanded }}
            />
        </aside>
    );
}

type ChatProps = Props & {
    billing?: BillingStatus;
    failed: boolean;
    refresh: () => Promise<void>;
    model?: BillingStatus["models"][number];
    setChosen: (id: string) => void;
    extras: boolean;
    setExtras: (v: boolean) => void;
    count: number;
    expanded: boolean;
    setExpanded: (v: boolean) => void;
};
function Conversation({
    saved,
    isOpen,
    onClose,
    onApply,
    billing,
    failed,
    refresh,
    model,
    setChosen,
    extras,
    setExtras,
    count,
    expanded,
    setExpanded,
}: ChatProps) {
    const latest = useRef({ saved, model });
    latest.current = { saved, model };
    const base = useRef(saved);
    const modelId = useRef(model?.id);
    const [picking, setPicking] = useState(false);
    useEffect(() => {
        if (!isOpen) setPicking(false);
    }, [isOpen]);
    const [transport] = useState(
        () =>
            new DiagramTransport({
                api: "/api/chat",
                prepareSendMessagesRequest: ({ messages, body }) => {
                    if (!body?.resume) {
                        base.current = latest.current.saved;
                        modelId.current = latest.current.model?.id;
                    }
                    return {
                        body: {
                            ...conversation(messages),
                            resume: body?.resume,
                            model: modelId.current,
                            context: contextOf(base.current, extras),
                        },
                    };
                },
            }),
    );
    const [progress, setProgress] = useState("");
    const { messages, sendMessage, setMessages, regenerate, status, stop, error, clearError } = useChat<ChatMessage>({
        transport,
        throttle: 48,
        onData: (part) => {
            if (part.type === "data-progress") setProgress(part.data);
        },
        onFinish: () => {
            setProgress("");
            void refresh();
        },
    });
    const canSend = !!billing && billing.remaining > 0 && !!model;
    const isBusy = status === "submitted" || status === "streaming";
    const classes = saved.diagram.nodes.filter((n) => !n.hiddenFromAI).map((n) => n.id);
    const log = useRef<HTMLDivElement>(null);
    const following = useRef(true);
    useEffect(() => {
        if (status === "submitted") following.current = true;
        if (isOpen && log.current && messages.length && following.current)
            log.current.scrollTop = log.current.scrollHeight;
    }, [messages, status, isOpen, progress]);
    const send = (text: string, label?: string) => {
        if (canSend && !isBusy) void sendMessage({ text, metadata: { label } });
    };
    return (
        <>
            <div hidden={picking && !!billing} className="flex flex-1 min-h-0 flex-col [&[hidden]]:hidden">
                <header className="flex shrink-0 items-center gap-1 border-b border-slate-100 bg-white px-3.5 py-3">
                    <span className="grid size-9 place-items-center rounded-xl bg-[#6548df] text-base text-white shadow-sm">
                        <FontAwesomeIcon icon={faSparkles} />
                    </span>
                    <div className="mr-auto ml-1.5 min-w-0">
                        <h2 className="text-[15px] leading-5 font-semibold">AI assistant</h2>
                        <p className="truncate text-xs text-slate-500">
                            {classes.length
                                ? `${classes.length} visible ${classes.length === 1 ? "class" : "classes"}`
                                : "New diagram"}
                            {count > 0 && ` · ${count} hidden`}
                        </p>
                    </div>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Clear chat"
                        title="Clear chat"
                        disabled={!messages.length || isBusy}
                        onClick={() => {
                            setMessages([]);
                            clearError();
                        }}
                    >
                        <FontAwesomeIcon icon={faTrash} />
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={expanded ? "Shrink assistant" : "Expand assistant"}
                        title={expanded ? "Shrink" : "Expand"}
                        onClick={() => setExpanded(!expanded)}
                    >
                        <FontAwesomeIcon icon={expanded ? faCompress : faExpand} />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Close assistant" title="Close" onClick={onClose}>
                        <FontAwesomeIcon icon={faXmark} />
                    </Button>
                </header>
                <div
                    ref={log}
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        following.current = el.scrollHeight - el.clientHeight - el.scrollTop < 70;
                    }}
                    role="log"
                    aria-label="Chat"
                    className="assistant-log flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]"
                >
                    {!messages.length && (
                        <AssistantWelcome hasClasses={classes.length > 0} disabled={!canSend || isBusy} send={send} />
                    )}
                    {messages.map((m, index) =>
                        m.role === "user" ? (
                            <div
                                key={m.id}
                                className="max-w-[88%] shrink-0 self-end rounded-2xl rounded-br-sm bg-[#ede9ff] px-3.5 py-2 text-[#322461]"
                            >
                                <ChatText text={m.metadata?.label ?? textOf(m)} classes={classes} />
                            </div>
                        ) : (
                            <div key={m.id} className="grid shrink-0 gap-3 empty:hidden">
                                {m.parts.map((p, i) => {
                                    if (p.type === "text") return <ChatText key={i} text={p.text} classes={classes} />;
                                    if (p.type === "tool-ask_question" && p.state === "input-available")
                                        return (
                                            <div key={i} className="grid gap-2">
                                                <ChatText text={p.input.question} classes={classes} />
                                                {index === messages.length - 1 && (
                                                    <>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {p.input.choices?.map((choice, j) => (
                                                                <button
                                                                    key={j}
                                                                    disabled={isBusy || !canSend}
                                                                    onClick={() => send(choice)}
                                                                    className="rounded-xl border border-violet-200 p-2 text-left text-sm text-violet-800 hover:bg-violet-50"
                                                                >
                                                                    {choice}
                                                                </button>
                                                            ))}
                                                        </div>
                                                        <span className="text-xs text-slate-500">
                                                            Type your own answer below.
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        );
                                    if (p.type === "tool-propose_changes" && p.state === "input-available")
                                        return index === messages.length - 1 && !isBusy && !error ? (
                                            <DiagramProposal
                                                key={p.toolCallId}
                                                base={base.current}
                                                current={saved}
                                                input={p.input}
                                                extras={extras}
                                                onApply={onApply}
                                                onRetry={canSend ? () => void regenerate() : undefined}
                                            />
                                        ) : null;
                                    if ("state" in p && p.state === "output-error")
                                        return (
                                            <p key={i} className="text-sm text-red-700">
                                                The model couldn’t complete this step. Try rephrasing.
                                            </p>
                                        );
                                    return null;
                                })}
                            </div>
                        ),
                    )}
                    {isBusy && (
                        <p
                            role="status"
                            className="flex shrink-0 items-center gap-2 text-sm font-medium text-violet-700"
                        >
                            <FontAwesomeIcon icon={faSparkles} className="motion-safe:animate-pulse" />
                            {progress || (status === "submitted" ? "Reading your request" : "Writing a response")}
                        </p>
                    )}
                    {error && (
                        <div role="alert" className="grid gap-2 text-sm text-red-700">
                            {error.message || "The assistant couldn’t answer."}
                            <Button size="sm" variant="outline" disabled={!canSend} onClick={() => void regenerate()}>
                                Try again
                            </Button>
                        </div>
                    )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-5 pt-2 pb-2.5 text-xs text-slate-600">
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="size-4 accent-violet-600"
                            checked={extras}
                            disabled={isBusy}
                            onChange={(e) => setExtras(e.target.checked)}
                        />
                        Include notes and source previews
                    </label>

                    {billing && billing.remaining <= 0 && (
                        <a href="/account#billing" className="underline">
                            Out of AI credits · View plans
                        </a>
                    )}
                </div>
                <div className="assistant-composer mx-3 shrink-0 rounded-t-2xl border border-b-0 border-slate-200 bg-white">
                    <MentionInput
                        classes={classes}
                        isBusy={isBusy}
                        disabled={!canSend}
                        onSend={send}
                        onStop={() => void stop()}
                    />
                </div>
            </div>
            <div
                className={
                    picking && billing
                        ? "contents"
                        : "assistant-controls mx-3 mb-3 shrink-0 flex items-center justify-between gap-2 rounded-b-2xl border border-t-0 border-slate-200 bg-white px-1 pb-1"
                }
            >
                {billing ? (
                    <>
                        <ModelPicker
                            open={picking}
                            setOpen={setPicking}
                            billing={billing}
                            model={model}
                            onSelect={setChosen}
                            busy={isBusy}
                        />
                        {!picking && (
                            <a href="/account#billing" className="mr-2 shrink-0 text-xs text-slate-500 hover:underline">
                                {usd(billing.remaining)} left
                            </a>
                        )}
                    </>
                ) : failed ? (
                    <button className="p-2 text-xs text-red-700" onClick={() => void refresh()}>
                        Couldn’t load AI credits. Retry
                    </button>
                ) : (
                    <p className="p-2 text-xs">Loading models…</p>
                )}
            </div>
        </>
    );
}
