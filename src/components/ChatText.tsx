import { mentionsIn } from "@/assistant/context";

// text of the chat: code blocks, `names` and @Classes stand out, the rest is shown as it is
export function ChatText({ text, classes }: { text: string; classes: string[] }) {
    const mentioned = mentionsIn(text, classes).map((n) => `@${n}`).sort((a, b) => b.length - a.length);

    const inline = (part: string) => {
        const pieces = part.split(/(`[^`\n]+`|@[\p{L}\p{N}_$]+)/gu);
        return pieces.map((piece, i) => {
            if (/^`[^`]+`$/.test(piece)) return <code key={i} className="rounded bg-black/5 px-1 font-mono text-[13px]">{piece.slice(1, -1)}</code>;
            return mentioned.includes(piece) ? <strong key={i} className="font-semibold text-violet-700">{piece}</strong> : piece;
        });
    };
    return (
        <div className="grid gap-2 text-sm leading-6">
            {text.split("```").map((part, i) => {
                if (i % 2) return <pre key={i} tabIndex={0} className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-100">{part.replace(/^[\w+#-]*\n/, "").trimEnd()}</pre>;
                return part.trim() && <p key={i} className="whitespace-pre-wrap break-words">{inline(part.trim())}</p>;
            })}
        </div>
    );
}
