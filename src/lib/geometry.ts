import type { Point, Rect } from "./layout";
import type { UmlLink } from "./uml";

export const center = (b: Rect) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

// where a line from inside the box toward "to" crosses its border
export function edge(box: Rect, from: Point, to: Point) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (!dx && !dy) return from;
    const t = Math.min(
        dx ? (box.x + (dx > 0 ? box.width : 0) - from.x) / dx : Infinity,
        dy ? (box.y + (dy > 0 ? box.height : 0) - from.y) / dy : Infinity,
    );
    return { x: from.x + dx * t, y: from.y + dy * t };
}

// how far to move a link sideways, so links between the same two classes don't cover each other
export function sideways(link: UmlLink, links: UmlLink[], a: Point, b: Point): Point {
    const pair = links.filter((l) => (l.from === link.from && l.to === link.to) || (l.from === link.to && l.to === link.from));
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (pair.length < 2 || !length) return { x: 0, y: 0 };
    const by = (pair.indexOf(link) - (pair.length - 1) / 2) * Math.min(16, 28 / (pair.length - 1)) * (link.from < link.to ? 1 : -1);
    return { x: (-(b.y - a.y) / length) * by, y: ((b.x - a.x) / length) * by };
}
