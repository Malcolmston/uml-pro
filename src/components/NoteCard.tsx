import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { NOTE_FOLD as FOLD, NOTE_HEADER, PAD, ROW, type NoteBox } from "@/lib/layout";
import { NAME_COLOR } from "@/lib/members";
import { NOTE_STYLE } from "@/lib/notes";

// a note or an error: a sheet with a folded corner
export function NoteCard({ box }: { box: NoteBox }) {
    const { x, y, width, height } = box;
    const { label, icon, color, fill } = NOTE_STYLE[box.note.kind];
    const right = x + width;

    return (
        <g color={color}>
            <path d={`M${x},${y} H${right - FOLD} L${right},${y + FOLD} V${y + height} H${x} Z`} fill={fill} stroke={color} />
            <path d={`M${right - FOLD},${y} V${y + FOLD} H${right}`} fill="white" stroke={color} />
            <FontAwesomeIcon icon={icon} x={x + PAD} y={y + 8} width={13} height={13} />
            <text x={x + PAD + 19} y={y + 19} fontWeight="bold" fill={color}>{label}</text>
            {box.lines.map((line, i) => <text key={i} x={x + PAD} y={y + NOTE_HEADER + (i + 1) * ROW - 5} fill={NAME_COLOR}>{line}</text>)}
        </g>
    );
}
