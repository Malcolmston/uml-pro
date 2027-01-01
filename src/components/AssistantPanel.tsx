import { accountPlan, track } from "@/observability/interaction";
import { useAccountId } from "@/accounts/RequireSession";
import { useChat } from "@ai-sdk/react";
import {
    faSparkles,
    faClockRotateLeft,
    faPlus,
    faXmark,
    faExpand,
    faCompress,
    faArrowDown,
} from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DiagramTransport } from "@/assistant/transport";
import { useEffect, useRef, useState } from "react";
import { fingerprint, restoreChat, type ChatIdentity, type ChatSummary, type SavedTurn } from "@/assistant/history";
import { chatList, chatTurns } from "@/projects/client";
import { ChatHistory } from "./ChatHistory";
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
import { Switch } from "./ui/switch";
import { Button } from "./ui/button";

type Props = {
    projectId: string;
    saved: Saved;
    isOpen: boolean;
    onClose: () => void;
    onApply: (next: Saved) => Saved;
    seed?: { text: string };
    onSeedUsed: () => void;
    onLocate: (id: string) => void;
    onWorking: (busy: boolean) => void;
    onUndo: () => void;
};

export function AssistantPanel(props: Props) {
    const [expanded, setExpanded] = useState(false);
    const [extras, setExtras] = useState(false);
    const [billing, setBilling] = useState<BillingStatus>();
    const user = useAccountId();
    const preference = "uml-pro:account:" + user + ":assistant-model";
    const [chosen, choose] = useState(() => {
        try {
            return user ? (localStorage.getItem(preference) ?? "") : "";
        } catch {
            return "";
        }
    });
    function setChosen(id: string) {
        choose(id);
        try {
            if (user) localStorage.setItem(preference, id);
        } catch {
            /* Session-only preference. */
        }
    }
    const [failed, setFailed] = useState(false);
    const request = useRef(0);
    const refresh = async () => {
        const id = ++request.current;
        setFailed(false);
        try {
            const r = await fetch("/api/billing", { cache: "no-store" });
            if (!r.ok) throw Error();
            const info: BillingStatus = await r.json();
            if (id === request.current) {
                setBilling(info);
                accountPlan(info.plan);
            }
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
                scope={JSON.stringify([extras, hidden])}
                {...props}
                {...{ billing, failed, refresh, model, setChosen, extras, setExtras, count, expanded, setExpanded }}
            />
        </aside>
    );
}

type ChatProps = Props & {
    scope: string;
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
    projectId,
    seed,
    onSeedUsed,
    onWorking,
    onUndo,
    onLocate,
    scope,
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
    const [thread, setThread] = useState<string>(() => crypto.randomUUID());
    const currentThread = useRef(thread);
    currentThread.current = thread;
    const identity = useRef<ChatIdentity | undefined>(undefined);
    const [browsing, setBrowsing] = useState(false);
    const [readOnly, setReadOnly] = useState(false);
    const modelId = useRef(model?.id);
    const [picking, setPicking] = useState(false);
    useEffect(() => {
        if (!isOpen) setPicking(false);
    }, [isOpen]);
    const [transport] = useState(
        () =>
            new DiagramTransport({
                api: "/api/chat",
                prepareSendMessagesRequest: async ({ messages, body }) => {
                    track(body?.resume ? "assistant.continue" : "assistant.request");
                    if (!body?.resume) {
                        base.current = latest.current.saved;
                        modelId.current = latest.current.model?.id;
                        identity.current = {
                            project: projectId,
                            thread: currentThread.current,
                            turn: crypto.randomUUID(),
                            base: await fingerprint(base.current),
                            scope: await fingerprint(scope),
                        };
                    }
                    return {
                        body: {
                            ...conversation(messages),
                            chat: identity.current,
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
        onError: () => track("assistant.error"),
        onFinish: ({ message, isAbort, isError }) => {
            const proposal = message.parts.find(
                (p) => p.type === "tool-propose_changes" && p.state === "input-available",
            );
            if (isAbort) track("assistant.stop");
            else if (!isError) {
                if (proposal?.type === "tool-propose_changes" && proposal.state === "input-available")
                    track("assistant.proposal", { "changes.count": proposal.input.changes.length });
                else
                    track(
                        message.parts.some((p) => p.type === "tool-ask_question")
                            ? "assistant.question"
                            : "assistant.answer",
                    );
            }
            setProgress("");
            void refresh();
        },
    });
    const [recent, setRecent] = useState<ChatSummary>();
    const [opening, setOpening] = useState(false);
    const [typing, setTyping] = useState(false);
    useEffect(() => {
        if (!isOpen || messages.length || browsing || seed) return;
        let live = true;
        chatList(projectId)
            .then((page) => {
                if (live) setRecent(page.items[0]);
            })
            .catch(() => {
                if (live) setRecent(undefined);
            });
        return () => {
            live = false;
        };
    }, [isOpen, messages.length, browsing, projectId, seed]);
    const canSend = !opening && !readOnly && !!billing && billing.remaining > 0 && !!model;
    const isBusy = status === "submitted" || status === "streaming";
    const classes = saved.diagram.nodes.filter((n) => !n.hiddenFromAI).map((n) => n.id);
    const log = useRef<HTMLDivElement>(null);
    const following = useRef(true);
    const [away, setAway] = useState(false);
    useEffect(() => {
        onWorking(isBusy);
    }, [isBusy, onWorking]);
    useEffect(() => {
        if (!seed) return;
        if (readOnly) newChat();
        setBrowsing(false);
        setPicking(false);
    }, [seed]);
    useEffect(() => {
        if (status === "submitted") {
            following.current = true;
            setAway(false);
        }
        if (isOpen && log.current && messages.length && following.current)
            log.current.scrollTop = log.current.scrollHeight;
    }, [messages, status, isOpen, progress, browsing]);
    const newChat = () => {
        setAway(false);
        following.current = true;
        setTyping(false);
        setThread(crypto.randomUUID());
        setMessages([]);
        clearError();
        setReadOnly(false);
        setBrowsing(false);
    };
    async function openThread(id: string, turns: SavedTurn[]) {
        if (!turns.length) throw Error("Chat unavailable");

        const snapshot = latest.current.saved;
        const restored = restoreChat(turns, await fingerprint(scope), await fingerprint(snapshot));
        base.current = snapshot;
        following.current = true;
        setReadOnly(restored.readOnly);
        setThread(id);
        clearError();
        setMessages(restored.messages);
        setBrowsing(false);

        setAway(false);
        setTyping(false);
    }
    async function openRecent(id: string) {
        if (opening || isBusy) return;
        setOpening(true);
        try {
            await openThread(id, await chatTurns(projectId, id));
        } catch {
            setRecent(undefined);
            setBrowsing(true);
        } finally {
            setOpening(false);
        }
    }
    const send = (text: string, label?: string) => {
        if (canSend && !isBusy) void sendMessage({ text, metadata: { label } });
    };
    return (
        <>
            {browsing && (
                <ChatHistory
                    projectId={projectId}
                    active={thread}
                    onBack={() => setBrowsing(false)}
                    onNew={newChat}
                    onDeleted={(id) => {
                        if (id === recent?.id) setRecent(undefined);
                        if (id === thread) {
                            newChat();
                            setBrowsing(true);
                        }
                    }}
                    onOpen={openThread}
                />
            )}
            <div
                hidden={browsing || (picking && !!billing)}
                className="flex flex-1 min-h-0 flex-col [&[hidden]]:hidden"
            >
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
                        aria-label="Chat history"
                        title="Chat history"
                        disabled={isBusy || opening}
                        onClick={() => setBrowsing(true)}
                    >
                        <FontAwesomeIcon icon={faClockRotateLeft} />
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="New chat"
                        title="New chat"
                        disabled={isBusy || opening}
                        onClick={newChat}
                    >
                        <FontAwesomeIcon icon={faPlus} />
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
                        setAway(!following.current);
                    }}
                    role="log"
                    aria-label="Chat"
                    className="assistant-log flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]"
                >
                    {!messages.length && (
                        <AssistantWelcome
                            hasClasses={classes.length > 0}
                            disabled={!canSend || isBusy}
                            send={send}
                            recent={!typing ? recent : undefined}
                            onRecent={openRecent}
                            opening={opening}
                        />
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
                                    if (p.type === "text")
                                        return (
                                            <ChatText
                                                key={i}
                                                text={p.text}
                                                classes={classes}
                                                onLocate={(id) => {
                                                    setExpanded(false);
                                                    onLocate(id);
                                                }}
                                            />
                                        );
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
                                                                    data-action="clarification"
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
                                                onApply={(next) => {
                                                    setExpanded(false);
                                                    return onApply(next);
                                                }}
                                                onUndo={onUndo}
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
                    {!readOnly && !isBusy && !error && messages.at(-1)?.metadata?.interrupted && (
                        <Button variant="outline" size="sm" disabled={!canSend} onClick={() => void regenerate()}>
                            Try again
                        </Button>
                    )}
                    {isBusy && (
                        <p
                            role="status"
                            className="flex shrink-0 items-center gap-2 text-sm font-medium text-violet-700"
                        >
                            <span className="assistant-pulse" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                            </span>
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
                {away && messages.length > 0 && (
                    <button
                        className="assistant-jump"
                        onClick={() => {
                            if (log.current) {
                                log.current.scrollTop = log.current.scrollHeight;
                                following.current = true;
                                setAway(false);
                            }
                        }}
                    >
                        <FontAwesomeIcon icon={faArrowDown} /> Jump to latest
                    </button>
                )}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-5 pt-1 pb-1.5 text-xs text-slate-600">
                    <Switch
                        label="Include notes and source previews"
                        checked={extras}
                        disabled={isBusy || opening}
                        className="assistant-extras"
                        onChange={setExtras}
                    />
                    {billing && billing.remaining <= 0 && (
                        <a href="/account#billing" className="underline">
                            Out of AI credits · View plans
                        </a>
                    )}
                </div>
                {readOnly && (
                    <p className="px-4 pb-2 text-xs text-slate-600">
                        Diagram access has changed. This chat is read-only to keep excluded content out of future
                        requests.{" "}
                        <button className="underline" onClick={newChat}>
                            Start a new chat
                        </button>
                    </p>
                )}
                <div
                    key={thread}
                    className="assistant-composer mx-3 shrink-0 rounded-t-2xl border border-b-0 border-slate-200 bg-white"
                >
                    <MentionInput
                        seed={readOnly || picking || browsing ? undefined : seed}
                        onSeedUsed={onSeedUsed}
                        onTyping={setTyping}
                        visible={isOpen && !picking && !browsing && !readOnly}
                        classes={classes}
                        isBusy={isBusy}
                        disabled={!canSend}
                        onSend={send}
                        onStop={() => void stop()}
                    />
                </div>
            </div>
            <div
                hidden={browsing}
                className={
                    browsing
                        ? "hidden"
                        : picking && billing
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
