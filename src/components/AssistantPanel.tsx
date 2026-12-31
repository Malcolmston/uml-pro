import {Choice} from "@/components/ui/select";
import { useChat } from "@ai-sdk/react";
import { faSparkles, faTrash, faXmark } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DefaultChatTransport } from "ai/ui";
import { useEffect, useRef, useState } from "react";
import { QUICK_ACTIONS } from "@/assistant/actions";
import { contextOf } from "@/assistant/context";
import type { ChatMessage } from "@/assistant/read-tools";
import type { Scope } from "@/assistant/scope";
import {usd,type BillingStatus} from "@/billing/plans";
import type { Saved } from "@/lib/saved";
import { ChatText } from "./ChatText";
import { MentionInput } from "./MentionInput";
import { Button } from "./ui/button";

const textOf = (m?: ChatMessage) => (m?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join("");

type Props = { saved: Saved; isOpen: boolean; onClose: () => void };

export function AssistantPanel({ saved, isOpen, onClose }: Props) {
    // the diagram as it is when a question is sent, not when the chat was opened
    const latest = useRef(saved);
    const [billing,setBilling]=useState<BillingStatus>();
    const [model,setModel]=useState("");
    const modelRef=useRef("");
    modelRef.current=model;
    const refresh=()=>fetch("/api/billing",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();return r.json() as Promise<BillingStatus>}).then(b=>{
        setBilling(b);setModel(m=>b.models.some(x=>x.id===m)?m:b.models[0]?.id??"");
    }).catch(()=>setBilling(undefined));
    useEffect(()=>{if(isOpen)void refresh();},[isOpen]);
    const [scope,setScope]=useState<Scope>("mentioned");
    const [notes,setNotes]=useState(false);
    const [source,setSource]=useState(false);
    const permissions=useRef({scope,notes,source});
    permissions.current={scope,notes,source};
    useEffect(() => { latest.current = saved; });
    const [transport] = useState(() => new DefaultChatTransport<ChatMessage>({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages }) => {
            const question = textOf(messages.findLast((m) => m.role === "user"));
            const {scope,notes,source}=permissions.current;
            const history=[{role:"user",parts:[{type:"text",text:question}]}];
            return { body: { messages:history,model:modelRef.current||undefined, context:contextOf(latest.current,question,scope,notes,source) } };
        },
    }));
    const { messages, sendMessage, setMessages, regenerate, status, stop, error } = useChat<ChatMessage>({
        transport,onFinish:()=>{void refresh();},
    });
    const canSend=!!billing&&billing.remaining>0&&!!model;
    const isBusy = status === "submitted" || status === "streaming";
    const classes = saved.diagram.nodes.map((n) => n.id);
    const isEmpty = !classes.length;

    const end = useRef<HTMLDivElement>(null);
    useEffect(() => end.current?.scrollIntoView({ block: "end" }), [messages, status, isOpen]);

    return (
        <aside aria-label="AI assistant" hidden={!isOpen}
            className="editor-assistant flex flex-col bg-background [&[hidden]]:hidden">
            <header className="flex items-center gap-2 border-b px-4 py-3">
                <FontAwesomeIcon icon={faSparkles} className="text-violet-600" />
                <h2 className="mr-auto font-semibold">AI assistant</h2>
                <Button size="icon-sm" variant="ghost" aria-label="Clear chat" title="Clear chat" disabled={!messages.length}
                    onClick={() => { void stop(); setMessages([]); }}><FontAwesomeIcon icon={faTrash} /></Button>
                <Button size="icon-sm" variant="ghost" aria-label="Close assistant" title="Close" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></Button>
            </header>

            <div className="grid gap-2 border-b px-3 py-3 text-xs">
                <label className="grid gap-1 font-medium">AI model
                    <Choice className="rounded-md border bg-background p-2" value={model} disabled={isBusy||!billing} onValueChange={selected=>setModel(selected)}>
                        <option value="" disabled>Select model</option>{billing?.models.map(m=><option key={m.id} value={m.id}>{m.id}</option>)}
                    </Choice>
                </label>
                <p className="text-muted-foreground">{billing?usd(billing.remaining)+" AI credits remaining":"Sign in or retry to load AI credits."} · <a href="/account#billing" className="underline">Plans</a></p>
                <label className="grid gap-1 font-medium">Diagram access
                    <Choice className="rounded-md border bg-background p-2" disabled={isBusy} value={scope} onValueChange={selected=>{setScope(selected as Scope);setMessages([]);}}>
                        <option value="none">No diagram data</option><option value="mentioned">Only @mentioned classes</option><option value="diagram">Current diagram</option>
                    </Choice>
                </label>
                <div className="flex flex-wrap gap-3"><label><input type="checkbox" className="mr-1" checked={notes} disabled={scope==="none"||isBusy} onChange={e=>{setNotes(e.target.checked);setMessages([])}}/> Include notes</label><label><input type="checkbox" className="mr-1" checked={source} disabled={scope==="none"||isBusy} onChange={e=>{setSource(e.target.checked);setMessages([])}}/> Allow source previews</label></div>
                <p className="text-muted-foreground">Read-only: code suggestions appear in chat. No files or diagrams are changed. Only the current question is sent; restate context for follow-ups.</p>
            </div>
            <div role="log" aria-label="Chat" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
                {!messages.length && (
                    <p className="text-sm leading-6 text-muted-foreground">
                        {isEmpty ? "Describe what you want to build to get code suggestions." : "Ask about your model or type @ to share a class."}
                        {" "}Only the scope you select is sent for this request.
                    </p>
                )}
                {messages.map((m) => m.role === "user" ? (
                    <div key={m.id} className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-violet-100 px-3 py-1.5"><ChatText text={m.metadata?.label ?? textOf(m)} classes={classes} /></div>
                ) : (
                    <div key={m.id} className="grid gap-3">
                        {m.parts.map((p, i) => {
                            if (p.type === "text") return <ChatText key={i} text={p.text} classes={classes} />;
                            if (p.type.startsWith("tool-")) return <p key={i} className="text-xs text-muted-foreground">Read-only diagram lookup</p>;
                            return null;
                        })}
                    </div>
                ))}
                {status === "submitted" && <p role="status" className="animate-pulse text-sm text-muted-foreground">Thinking</p>}
                {error && (
                    <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                        {error.message || "The assistant couldn't answer."}
                        <Button size="sm" variant="outline" disabled={!canSend} onClick={() => void regenerate()}>Try again</Button>
                    </div>
                )}
                <div ref={end} />
            </div>

            <div role="group" aria-label="Quick actions" className="flex flex-wrap gap-1.5 border-t p-3 pb-0">
                {QUICK_ACTIONS.map((a) => (
                    <button key={a.label} type="button" disabled={!canSend || isBusy || isEmpty || scope!=="diagram"} onClick={() => void sendMessage({ text: a.prompt, metadata: { label: a.label } })}
                        className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
                        <FontAwesomeIcon icon={a.icon} style={{ color: a.color }} /> {a.label}
                    </button>
                ))}
            </div>
            <MentionInput classes={classes} isBusy={isBusy} disabled={!canSend} onSend={(text) => void sendMessage({ text })} onStop={() => void stop()} />
        </aside>
    );
}
