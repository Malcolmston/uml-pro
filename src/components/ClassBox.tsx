import { faCaretDown, faCaretRight } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PAD, ROW, TAG_GAP, tagWidth, type Box, type Open } from "@/lib/layout";
import { modifierColor, NAME_COLOR } from "@/lib/members";
import { tagColor } from "@/lib/notes";
import { MemberText } from "./MemberText";

type Props = { box: Box; open?: Open; outline?: string; onToggle?: (key: string) => void; onEditTag?: (tag: string) => void };

// how a class looks, in the diagram and in a preview; "outline" marks it with a thick border of that color
export function ClassBox({ box, open = {}, outline, onToggle, onEditTag }: Props) {
    const { node } = box;
    const mid = box.x + box.width / 2;
    const tags = node.tags ?? [];
    let top = box.y + box.header;
    let left = mid - (tags.reduce((sum, t) => sum + tagWidth(t), 0) + TAG_GAP * (tags.length - 1)) / 2;

    return (
        <>
            <rect x={box.x} y={box.y} width={box.width} height={box.height} fill="white" stroke={outline ?? "black"} strokeWidth={outline ? 3 : 1} />
            <text x={mid} y={box.y + 20} textAnchor="middle" fontWeight="bold" fill={NAME_COLOR}
                fontStyle={node.kind === "abstract" ? "italic" : undefined}>
                {node.id}
            </text>
            {box.stereotype && (
                <text x={mid} y={box.y + 38} textAnchor="middle" fill={modifierColor("abstract")}>«{box.stereotype}»</text>
            )}

            {tags.map((tag) => {
                const x = left;
                left += tagWidth(tag) + TAG_GAP;
                return (
                    <g key={tag} data-tag={tag} onDoubleClick={onEditTag && ((e) => { e.stopPropagation(); onEditTag(tag); })}>
                        <rect x={x} y={top - 25} width={tagWidth(tag)} height={17} rx={8.5} fill={tagColor(tag)} />
                        <text x={x + tagWidth(tag) / 2} y={top - 12.5} textAnchor="middle" fontSize={11} fill="white">{tag}</text>
                    </g>
                );
            })}

            {box.sections.map((rows, s) => {
                const start = top;
                top += rows.length * ROW + PAD;

                return (
                    <g key={s}>
                        <line x1={box.x} y1={start} x2={box.x + box.width} y2={start} stroke="black" />
                        {rows.map((row, i) => {
                            const x = box.x + PAD;
                            const y = start + (i + 1) * ROW;

                            if ("member" in row) return <MemberText key={i} member={row.member} x={x} y={y} />;
                            if ("constant" in row) return <text key={i} x={x} y={y} fill={NAME_COLOR}>{row.constant}</text>;

                            return (
                                <g key={row.key} fill="#475569" color="#475569" role="button" tabIndex={onToggle ? 0 : -1} aria-label={row.label}
                                    aria-expanded={!!open[row.key]}
                                    className="cursor-pointer select-none"
                                    onClick={() => onToggle?.(row.key)}
                                    onDoubleClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        if (e.key !== "Enter" && e.key !== " ") return;
                                        e.preventDefault(); // stop Space from scrolling
                                        onToggle?.(row.key);
                                    }}>
                                    <FontAwesomeIcon icon={open[row.key] ? faCaretDown : faCaretRight} x={x - 2} y={y - 10} width={12} height={12} />
                                    <text x={x + 14} y={y}>{row.label}</text>
                                </g>
                            );
                        })}
                    </g>
                );
            })}
        </>
    );
}
