import { layout, type Offsets } from "@/lib/layout";
import { errorOutline } from "@/lib/notes";
import type { Diagram } from "@/lib/uml";
import { ClassBox } from "./ClassBox";
import { FrameBox } from "./FrameBox";
import { LinkLine, LinkMarkers } from "./LinkLine";
import { NoteCard } from "./NoteCard";
import { NoteLine } from "./NoteLine";

type Props = { diagram: Diagram; within?: Diagram; offsets?: Offsets; className: string };

// a diagram to look at, not to edit; "within" is the whole diagram when this is a part of it
export function DiagramPicture({ diagram, within, offsets = {}, className }: Props) {
    const { links, notes = [] } = diagram;
    const { boxes, frames, noteBoxes, width, height } = layout(diagram, {}, offsets, 0, within);
    const find = (id?: string) => boxes.find((b) => b.node.id === id);

    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden
            className={`pointer-events-none select-none font-mono text-[13px] ${className}`}>
            {links.length > 0 && <LinkMarkers />}
            {frames.map((f) => <FrameBox key={f.id} frame={f} />)}
            {links.map((l) => <LinkLine key={`${l.from}-${l.to}-${l.type}`} link={l} links={links} from={find(l.from)!} to={find(l.to)!} />)}
            {noteBoxes.map((b) => find(b.note.on) && <NoteLine key={b.note.id} box={b} about={find(b.note.on)!} />)}
            {boxes.map((b) => <ClassBox key={b.node.id} box={b} outline={errorOutline(b.node.id, notes)} />)}
            {noteBoxes.map((b) => <NoteCard key={b.note.id} box={b} />)}
        </svg>
    );
}
