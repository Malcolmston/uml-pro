import { LANGUAGES } from "@/lib/languages";
import { CodeEditor } from "./CodeEditor";
import { mentionsIn } from "@/assistant/context";

const fencedCode = (part: string) => {
    const header = part.match(/^([\w+#-]*)\r?\n/);
    const name = header?.[1]?.toLowerCase() ?? "";
    const language = LANGUAGES.find(
        (l) => l.id === name || l.aceMode === name || l.label.toLowerCase() === name || l.extensions.includes(name),
    );
    const value = (header ? part.slice(header[0].length) : part).trimEnd();
    return {
        value,
        mode: language?.aceMode ?? "text",
        height: Math.min(320, Math.max(80, value.split("\n").length * 19 + 24)),
    };
};

// text of the chat: code blocks, `names` and @Classes stand out, the rest is shown as it is
export function ChatText({
    text,
    classes,
    onLocate,
}: {
    text: string;
    classes: string[];
    onLocate?: (id: string) => void;
}) {
    const mentioned = mentionsIn(text, classes)
        .map((n) => `@${n}`)
        .sort((a, b) => b.length - a.length);

    const inline = (part: string) => {
        const pieces = part.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|@[\p{L}\p{N}_$]+)/gu);
        return pieces.map((piece, i) => {
            if (piece.startsWith("**") && piece.endsWith("**"))
                return (
                    <strong key={i} className="font-semibold">
                        {piece.slice(2, -2)}
                    </strong>
                );
            if (/^`[^`]+`$/.test(piece))
                return (
                    <code key={i} className="rounded bg-black/5 px-1 font-mono text-[13px]">
                        {piece.slice(1, -1)}
                    </code>
                );
            if (onLocate && mentioned.includes(piece))
                return (
                    <button
                        key={i}
                        type="button"
                        className="assistant-reference"
                        data-action="locate class"
                        title="Find on canvas"
                        onClick={() => onLocate(piece.slice(1))}
                    >
                        {piece}
                    </button>
                );
            return mentioned.includes(piece) ? (
                <strong key={i} className="font-semibold text-violet-700">
                    {piece}
                </strong>
            ) : (
                piece
            );
        });
    };
    return (
        <div className="grid gap-2 text-sm leading-6">
            {text.split("```").map((part, i) => {
                if (i % 2) {
                    const block = fencedCode(part);
                    return (
                        <CodeEditor
                            key={i}
                            value={block.value}
                            mode={block.mode}
                            height={block.height}
                            label="Assistant code example"
                        />
                    );
                }
                return (
                    part.trim() && (
                        <p key={i} className="whitespace-pre-wrap break-words">
                            {inline(part.trim())}
                        </p>
                    )
                );
            })}
        </div>
    );
}
