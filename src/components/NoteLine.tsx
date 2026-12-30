import { center, edge } from "@/lib/geometry";
import type { NoteBox, Rect } from "@/lib/layout";
import { NOTE_STYLE } from "@/lib/notes";

// from a note to the class it is about
export function NoteLine({ box, about }: { box: NoteBox; about: Rect }) {
    const p1 = edge(box, center(box), center(about));
    const p2 = edge(about, center(about), center(box));
    return <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={NOTE_STYLE[box.note.kind].color} strokeDasharray="3 4" />;
}
