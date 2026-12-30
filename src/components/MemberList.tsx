import { faPlus } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRef, useState } from "react";
import type { Kind, Member, Modifier } from "@/lib/uml";
import { PHONE, useMedia } from "@/lib/useMedia";
import { Dialog } from "./Dialog";
import { MemberRow } from "./MemberRow";
import { MemberSummary } from "./MemberSummary";
import { Button } from "./ui/button";

type Props = { word: "Field" | "Method"; kind: Kind; members: Member[]; classes: string[]; onChange: (members: Member[]) => void };

function modifiersFor(word: Props["word"], kind: Kind): Modifier[] {
    if (word === "Field") return ["static", "final"];
    if (kind === "interface") return ["static", "default"];
    return kind === "abstract" ? ["static", "final", "abstract"] : ["static", "final"];
}

const COLOR = { Field: "#2563EB", Method: "#7C3AED" };

// the fields or the methods of a class, one row each; on a phone a row opens in a popup of its own
export function MemberList({ word, kind, members, classes, onChange }: Props) {
    // rows need a key of their own, as names change while typing
    const next = useRef(members.length);
    const [keys, setKeys] = useState(() => members.map((_, i) => i));
    const [added, setAdded] = useState<number>();
    const isPhone = useMedia(PHONE);
    const [opened, setOpened] = useState<number>();
    const at = keys.indexOf(opened ?? -1);
    const blank: Member = word === "Field" ? { access: "private", name: "", type: "String" } : { access: "public", name: "", type: "void", params: [] };

    const add = () => {
        const key = next.current++;
        setAdded(key);
        setOpened(key);
        setKeys([...keys, key]);
        onChange([...members, blank]);
    };
    const remove = (i: number) => {
        setKeys(keys.filter((_, at) => at !== i));
        onChange(members.filter((_, at) => at !== i));
    };

    const row = (m: Member, i: number) => (
        <MemberRow member={m} word={word} modifiers={modifiersFor(word, kind)} classes={classes} isNew={keys[i] === added}
            onChange={(member) => onChange(members.map((old, at) => (at === i ? member : old)))} onRemove={() => remove(i)} />
    );

    return (
        <section aria-label={`${word}s`}>
            <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-sm font-medium" style={{ color: COLOR[word] }}>{word}s</h3>
                <Button type="button" size="sm" onClick={add} style={{ background: COLOR[word] }}>
                    <FontAwesomeIcon icon={faPlus} /> {word}
                </Button>
            </div>
            <ul className="grid gap-2">
                {members.map((m, i) => (
                    <li key={keys[i]} aria-label={m.name || `new ${word.toLowerCase()}`}>
                        {isPhone ? <MemberSummary member={m} word={word} onOpen={() => setOpened(keys[i])} /> : row(m, i)}
                    </li>
                ))}
            </ul>
            {isPhone && opened !== undefined && at >= 0 && (
                <Dialog title={word} onClose={() => setOpened(undefined)}>
                    <div onKeyDown={(e) => {
                        // Enter finishes this popup, not the whole class
                        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement) || e.defaultPrevented) return;
                        e.preventDefault();
                        setOpened(undefined);
                    }}>{row(members[at]!, at)}</div>
                    <div className="mt-4 flex justify-end"><Button type="button" onClick={() => setOpened(undefined)}>Done</Button></div>
                </Dialog>
            )}
        </section>
    );
}
