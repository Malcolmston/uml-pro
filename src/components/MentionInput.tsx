import { faPaperPlaneTop, faStop } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { track } from "@/observability/interaction";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";

const SHOWN = 7;

type Props = {
    onTyping: (active: boolean) => void;
    visible: boolean;
    seed?: { text: string };
    onSeedUsed: () => void;
    classes: string[];
    isBusy: boolean;
    disabled?: boolean;
    onSend: (text: string) => void;
    onStop: () => void;
};

// the box to write in; typing @ lists the classes
export function MentionInput({
    onTyping,
    visible,
    seed,
    onSeedUsed,
    classes,
    isBusy,
    disabled,
    onSend,
    onStop,
}: Props) {
    const [text, setText] = useState("");
    const [caret, setCaret] = useState(0);
    const [active, setActive] = useState(0);
    const [isClosed, setIsClosed] = useState(false);
    const ref = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        onTyping(!!text.trim());
    }, [text, onTyping]);
    const inserted = useRef<Props["seed"]>(undefined);
    useLayoutEffect(() => {
        if (!visible) return;
        if (seed && inserted.current !== seed) {
            inserted.current = seed;
            const next = (text.trimEnd() ? text.trimEnd() + " " : "") + seed.text;
            setText(next);
            setCaret(next.length);
            setIsClosed(true);
            onSeedUsed();
            ref.current?.focus({ preventScroll: true });
        }
        if (matchMedia("(pointer:fine)").matches) {
            const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
            return () => cancelAnimationFrame(frame);
        }
    }, [seed, visible]);
    const typed = /(?:^|[\s(])@([\p{L}\p{N}_$]*)$/u.exec(text.slice(0, caret))?.[1];
    const found =
        typed === undefined || isClosed
            ? []
            : classes
                  .filter((c) => c.toLowerCase().includes(typed.toLowerCase()))
                  .sort(
                      (a, b) =>
                          Number(b.toLowerCase().startsWith(typed.toLowerCase())) -
                          Number(a.toLowerCase().startsWith(typed.toLowerCase())),
                  )
                  .slice(0, SHOWN);
    const at = Math.min(active, found.length - 1);

    // React puts the caret at the end after a change, so it is set again
    const wanted = useRef<number>(undefined);
    useLayoutEffect(() => {
        if (wanted.current === undefined) return;
        ref.current!.setSelectionRange(wanted.current, wanted.current);
        wanted.current = undefined;
    });

    const insert = (name: string) => {
        track("ui.select", { "ui.area": "assistant", "ui.control": "class" });
        const start = caret - typed!.length;
        wanted.current = start + name.length + 1;
        setText(`${text.slice(0, start)}${name} ${text.slice(caret)}`);
        setCaret(wanted.current);
        ref.current!.focus();
    };
    const send = () => {
        if (!text.trim() || isBusy || disabled) return;
        onSend(text.trim());
        setText("");
        setCaret(0);
        ref.current?.focus({ preventScroll: true });
    };
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.nativeEvent.isComposing) return;
        if (found.length) {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step) {
                e.preventDefault();
                return setActive((at + step + found.length) % found.length);
            }
            if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                return insert(found[at]!);
            }
            if (e.key === "Escape") {
                e.stopPropagation();
                return setIsClosed(true);
            }
        }
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
        }
    };

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                send();
            }}
            className="relative flex items-start gap-2 px-3 pt-3"
        >
            {found.length > 0 && (
                <ul
                    id="mentions"
                    role="listbox"
                    aria-label="Classes"
                    className="absolute z-10 max-h-[28dvh] overflow-y-auto inset-x-3 bottom-full mb-1 rounded-md border bg-background p-1 shadow-lg"
                >
                    {found.map((name, i) => (
                        <li
                            key={name}
                            id={`mention-${i}`}
                            role="option"
                            aria-selected={i === at}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                insert(name);
                            }}
                            onMouseEnter={() => setActive(i)}
                            className="cursor-pointer truncate rounded px-2 py-1 font-mono text-sm aria-selected:bg-violet-100 aria-selected:text-violet-800"
                        >
                            @{name}
                        </li>
                    ))}
                </ul>
            )}
            <Textarea
                ref={ref}
                aria-label="Message"
                value={text}
                rows={2}
                placeholder="Describe your diagram or ask a question…"
                className="max-h-[min(22dvh,180px)] min-h-12 resize-none border-0 p-0 shadow-none focus-visible:ring-0"
                role="combobox"
                aria-expanded={found.length > 0}
                aria-controls="mentions"
                aria-activedescendant={found.length ? `mention-${at}` : undefined}
                onChange={(e) => {
                    setText(e.target.value);
                    setCaret(e.target.selectionStart);
                    setActive(0);
                    setIsClosed(false);
                }}
                onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
                onKeyDown={onKeyDown}
            />
            {isBusy ? (
                <Button type="button" size="icon" variant="outline" aria-label="Stop" title="Stop" onClick={onStop}>
                    <FontAwesomeIcon icon={faStop} />
                </Button>
            ) : (
                <Button
                    type="submit"
                    size="icon"
                    aria-label="Send"
                    title="Send"
                    disabled={disabled || !text.trim()}
                    className="rounded-xl bg-[#6548df] hover:bg-violet-700"
                >
                    <FontAwesomeIcon icon={faPaperPlaneTop} />
                </Button>
            )}
        </form>
    );
}
