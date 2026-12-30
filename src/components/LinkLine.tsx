import { center, edge, sideways } from "@/lib/geometry";
import type { Rect } from "@/lib/layout";
import type { Relation, UmlLink } from "@/lib/uml";

const LINK_STYLE: Record<Relation, { dashed?: boolean; start?: string; end?: string }> = {
    extends: { end: "triangle" },
    implements: { dashed: true, end: "triangle" },
    composition: { start: "filled-diamond" },
    aggregation: { start: "hollow-diamond" },
    association: { end: "arrow" },
    dependency: { dashed: true, end: "arrow" },
};

const marker = (id: string, w: number, h: number, refX: number, d: string, fill: string) => (
    <marker id={id} markerWidth={w} markerHeight={h} refX={refX} refY={h / 2}
        orient="auto" markerUnits="userSpaceOnUse" overflow="visible">
        <path d={d} fill={fill} stroke="#475569" />
    </marker>
);

export const LinkMarkers = () => (
    <defs>
        {marker("triangle", 12, 12, 12, "M0,0 L12,6 L0,12 Z", "white")}
        {marker("arrow", 10, 10, 10, "M0,0 L10,5 L0,10", "none")}
        {marker("filled-diamond", 16, 10, 0, "M0,5 L8,0 L16,5 L8,10 Z", "#475569")}
        {marker("hollow-diamond", 16, 10, 0, "M0,5 L8,0 L16,5 L8,10 Z", "white")}
    </defs>
);

type Props = { link: UmlLink; links: UmlLink[]; from: Rect; to: Rect };

// the line of a relation, its ends and its label
export function LinkLine({ link, links, from, to }: Props) {
    const { type, label } = link;
    const side = sideways(link, links, center(from), center(to));
    const start = { x: center(from).x + side.x, y: center(from).y + side.y };
    const end = { x: center(to).x + side.x, y: center(to).y + side.y };
    const p1 = edge(from, start, end);
    const p2 = edge(to, end, start);
    const style = LINK_STYLE[type];

    return (
        <>
            {/* a wide invisible line, so the thin one is easy to right-click */}
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                stroke="#475569"
                strokeDasharray={style.dashed ? "6 4" : undefined}
                markerStart={style.start && `url(#${style.start})`}
                markerEnd={style.end && `url(#${style.end})`} />
            {label && (
                <text x={(p1.x + p2.x) / 2} y={(p1.y + p2.y) / 2 + 4} textAnchor="middle" fontSize={11}
                    fill="#475569" stroke="var(--diagram)" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
                    {label}
                </text>
            )}
        </>
    );
}
