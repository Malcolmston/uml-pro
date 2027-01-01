import { track } from "@/observability/interaction";
import { useEffect, useState } from "react";
import { dropEmptyHosts } from "./edit";
import { carryOffsets, type Offsets } from "./layout";
import { load, type Saved } from "./saved";
import type { Diagram } from "./uml";
import { useCloudSync } from "@/projects/useCloudSync";
import type { ProjectDocument } from "@/projects/contracts";

const LIMIT = 100; // undo steps

// "gesture" is the drag that made "now", so that one drag is one undo step
type History = { past: Saved[]; now: Saved; future: Saved[]; gesture?: object };

const push = ({ past, now }: History, next: Saved, gesture?: object): History => ({
    past: [...past, now].slice(-LIMIT),
    now: next,
    future: [],
    gesture,
});

// the diagram and where its boxes were dragged, with undo, kept in this browser under "key" between visits
export function useDiagram(key: string, initial: Diagram, cloud?: ProjectDocument) {
    const [history, setHistory] = useState<History>(() => ({
        past: [],
        now: cloud?.snapshot ?? load(key) ?? { diagram: initial, offsets: {} },
        future: [],
    }));
    const { now, past, future } = history;
    const [storageStatus, setStorageStatus] = useState<"saving" | "saved" | "error">("saving");

    const sync = useCloudSync(
        cloud,
        now,
        (snapshot) => setHistory({ past: [], now: snapshot, future: [] }),
        key + ":draft",
    );
    useEffect(() => {
        if (cloud) return;
        try {
            localStorage.setItem(key, JSON.stringify(now));
            setStorageStatus("saved");
        } catch {
            setStorageStatus("error");
        }
    }, [key, now, cloud]);

    return {
        ...now,
        storageStatus: cloud ? sync.status : storageStatus,
        retry: sync.retry,
        listed: sync.listed,
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        // "renamed" is a class whose name the edit changes
        change: (edit: (diagram: Diagram) => Diagram, renamed?: { from: string; to: string }) => {
            track("diagram.change");
            setHistory((h) => {
                const before = h.now.diagram;
                const diagram = dropEmptyHosts(edit(before));
                if (JSON.stringify(diagram) === JSON.stringify(before)) return h;
                return push(h, { diagram, offsets: carryOffsets(before, diagram, h.now.offsets, renamed) });
            });
        },
        // the diagram and the positions at once, as one undo step
        replace: (next: Saved) => {
            const applied = { ...next, diagram: dropEmptyHosts(next.diagram) };
            setHistory((h) => push(h, applied));
            track("diagram.replace");
            return applied;
        },
        setOffsets: (edit: (offsets: Offsets) => Offsets, gesture?: object) =>
            setHistory((h) => {
                const offsets = edit(h.now.offsets);
                if (offsets === h.now.offsets) return h;
                const next = { ...h.now, offsets };
                return gesture && h.gesture === gesture ? { ...h, now: next } : push(h, next, gesture);
            }),
        undo: () => {
            track("diagram.undo");
            setHistory((h) => {
                const last = h.past.at(-1);
                return last ? { past: h.past.slice(0, -1), now: last, future: [h.now, ...h.future] } : h;
            });
        },
        redo: () => {
            track("diagram.redo");
            setHistory((h) => {
                const [next, ...rest] = h.future;
                return next ? { past: [...h.past, h.now], now: next, future: rest } : h;
            });
        },
    };
}
