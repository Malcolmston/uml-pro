import { useEffect, useState } from "react";
import { faArrowLeft, faMessage, faPlus, faTrash } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { chatList, chatTurns, projectAction } from "@/projects/client";
import type { ChatSummary, SavedTurn } from "@/assistant/history";
import { Button } from "./ui/button";

type Props = {
    projectId: string;
    active: string;
    onBack: () => void;
    onNew: () => void;
    onOpen: (id: string, turns: SavedTurn[]) => Promise<void>;
    onDeleted: (id: string) => void;
};
export function ChatHistory({ projectId, active, onBack, onNew, onOpen, onDeleted }: Props) {
    const [page, setPage] = useState(0);
    const [attempt, setAttempt] = useState(0);
    const [data, setData] = useState<{ items: ChatSummary[]; hasMore: boolean }>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [removing, setRemoving] = useState("");
    useEffect(() => {
        let live = true;
        setError("");
        setData(undefined);
        setRemoving("");
        chatList(projectId, page * 30)
            .then((value) => {
                if (!live) return;
                if (page && !value.items.length) setPage(page - 1);
                else setData(value);
            })
            .catch(() => {
                if (live) setError("Couldn’t load chat history.");
            });
        return () => {
            live = false;
        };
    }, [projectId, page, attempt]);
    async function run(id: string, remove = false) {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            if (remove) {
                await projectAction({ action: "deleteChat", id: projectId, thread: id });
                onDeleted(id);
                setAttempt((n) => n + 1);
            } else {
                const turns = await chatTurns(projectId, id);
                if (!turns.length) throw Error();
                await onOpen(id, turns);
            }
        } catch {
            setError(remove ? "Couldn’t delete this chat." : "Couldn’t open this chat.");
        } finally {
            setBusy(false);
        }
    }
    return (
        <section aria-label="Chat history" className="flex min-h-0 flex-1 flex-col">
            <header className="flex items-center gap-2 border-b border-slate-100 p-3">
                <Button variant="ghost" size="icon-sm" disabled={busy} aria-label="Back to assistant" onClick={onBack}>
                    <FontAwesomeIcon icon={faArrowLeft} />
                </Button>
                <h2 className="mr-auto text-[15px] font-semibold">Chat history</h2>
                <Button size="sm" variant="outline" disabled={busy} onClick={onNew}>
                    <FontAwesomeIcon icon={faPlus} />
                    New chat
                </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-auto p-3">
                <p className="mb-3 px-2 text-xs text-slate-500">Only you can see your chats for this project.</p>
                {error && (
                    <p role="alert" className="p-2 text-sm text-red-700">
                        {error}{" "}
                        <button className="underline" onClick={() => setAttempt((n) => n + 1)}>
                            Retry
                        </button>
                    </p>
                )}
                {((!data && !error) || busy) && (
                    <p className="p-2 text-sm" role="status">
                        {busy ? "Working…" : "Loading chats…"}
                    </p>
                )}
                {data && !data.items.length && (
                    <div className="mt-12 grid justify-items-center gap-3 text-sm text-slate-500">
                        <FontAwesomeIcon icon={faMessage} className="text-2xl text-violet-500" />
                        <strong>No saved chats yet</strong>
                        <p>Ask a question to start your first chat.</p>
                    </div>
                )}
                {data?.items.map((item) => (
                    <div
                        key={item.id}
                        className={`mb-1 flex items-center gap-1 rounded-xl p-2 ${active === item.id ? "bg-violet-50" : "hover:bg-slate-50"}`}
                    >
                        {removing === item.id ? (
                            <>
                                <span className="mr-auto text-sm">Delete this chat?</span>
                                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving("")}>
                                    Cancel
                                </Button>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={busy}
                                    onClick={() => void run(item.id, true)}
                                >
                                    Delete
                                </Button>
                            </>
                        ) : (
                            <>
                                <button
                                    className="min-w-0 flex-1 text-left"
                                    disabled={busy}
                                    data-action="open chat"
                                    onClick={() => void run(item.id)}
                                >
                                    <span className="line-clamp-2 break-words text-sm font-medium">{item.title}</span>
                                    <span className="mt-1 block text-xs text-slate-500">
                                        {new Date(item.updated).toLocaleString(undefined, {
                                            month: "short",
                                            day: "numeric",
                                            hour: "numeric",
                                            minute: "2-digit",
                                        })}{" "}
                                        · {item.turns} {item.turns === 1 ? "request" : "requests"}
                                    </span>
                                </button>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    disabled={busy}
                                    data-action="delete chat"
                                    aria-label={"Delete chat " + item.title}
                                    onClick={() => setRemoving(item.id)}
                                >
                                    <FontAwesomeIcon icon={faTrash} className="text-slate-500" />
                                </Button>
                            </>
                        )}
                    </div>
                ))}
                {data && (!!page || data.hasMore) && (
                    <nav className="flex justify-between pt-2">
                        <Button size="sm" variant="ghost" disabled={!page || busy} onClick={() => setPage(page - 1)}>
                            Newer
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            disabled={!data.hasMore || busy}
                            onClick={() => setPage(page + 1)}
                        >
                            Older
                        </Button>
                    </nav>
                )}
            </div>
        </section>
    );
}
