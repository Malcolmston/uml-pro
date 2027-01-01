import { track } from "@/observability/interaction";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Point } from "@/lib/layout";

type Props = Point & {
    label: string;
    onActivate?: () => void;
    onMove: (x: number, y: number, gesture: object) => void;
};

const pointer = (e: PointerEvent<SVGCircleElement>): Point => {
    const svg = e.currentTarget.ownerSVGElement!;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
};

// the dot on a top-left corner; onMove gets the corner's new position and
// one object for the whole drag, and onActivate is the Enter key
export function DragDot({ x, y, label, onActivate, onMove }: Props) {
    const grab = useRef<Point | null>(null); // from the corner to the pointer
    const held = useRef({}); // the arrow key being held down
    const moved = useRef(false);

    const start = (e: PointerEvent<SVGCircleElement>) => {
        if (e.button !== 0 || e.ctrlKey) return; // ctrl-click opens the menu on a Mac
        const p = pointer(e);
        moved.current = false;
        grab.current = { x: p.x - x, y: p.y - y };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const drag = (e: PointerEvent<SVGCircleElement>) => {
        if (!grab.current) return;
        const p = pointer(e);
        const to = { x: p.x - grab.current.x, y: p.y - grab.current.y };
        if (!moved.current && Math.hypot(to.x - x, to.y - y) < 3) return; // a click that shook a little
        if (!moved.current) track("ui.drag", { "ui.area": "canvas" });
        moved.current = true;
        onMove(to.x, to.y, grab.current);
    };
    const nudge = (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault(); // or the same key press would submit the dialog it opens
            return onActivate?.();
        }
        const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
        if (!step) return;
        e.preventDefault();
        if (!e.repeat) {
            held.current = {};
            track("diagram.move");
        }
        onMove(x + step[0]!, y + step[1]!, held.current);
    };

    return (
        <circle
            cx={x}
            cy={y}
            r={5}
            fill="#475569"
            stroke="transparent"
            strokeWidth={10}
            pointerEvents="all"
            role="button"
            tabIndex={0}
            aria-label={`Move ${label} (drag, or use the arrow keys)`}
            className="cursor-grab touch-none active:cursor-grabbing"
            onPointerDown={start}
            onPointerMove={drag}
            onLostPointerCapture={() => {
                grab.current = null;
            }}
            onClick={(e) => {
                if (moved.current) e.stopPropagation();
            }} // the end of a drag isn't a click
            onKeyDown={nudge}
        />
    );
}
