import { layout, type Rect } from "@/lib/layout";
import type { Saved } from "@/lib/saved";
import { snapshotSchema } from "@/projects/contracts";
import { applyChanges, type Step } from "./changes";
import { proposal } from "./schema";
import { projectDiagram } from "./scope";

// Keep existing components in place. Resolve collisions only for the boxes
// being added or moved, using the same geometry as the editor.
function spaceComponents(saved: Saved, moving: Set<string>, steps: Step[]) {
    if (!moving.size) return saved;
    const { boxes, noteBoxes } = layout(saved.diagram, {}, saved.offsets, 0);
    const occupied: Rect[] = [...noteBoxes, ...boxes.filter((b) => !moving.has(b.node.id))];
    const offsets = { ...saved.offsets };
    for (const box of boxes.filter((b) => moving.has(b.node.id))) {
        const start = box.y;
        const horizontal = occupied
            .filter((b) => box.x < b.x + b.width + 16 && box.x + box.width + 16 > b.x)
            .sort((a, b) => a.y - b.y);
        for (const other of horizontal) {
            if (box.y < other.y + other.height + 16 && box.y + box.height + 16 > other.y)
                box.y = other.y + other.height + 32;
        }
        occupied.push(box);
        if (box.y !== start) {
            const old = offsets[box.node.id] ?? { x: 0, y: 0 };
            offsets[box.node.id] = { x: old.x, y: old.y + box.y - start };
            steps.push({ title: `Space ${box.node.id} below nearby components`, tone: "edit", lines: [] });
        }
    }
    return { ...saved, offsets };
}

export function reviewProposal(before: Saved, input: unknown, includeExtras: boolean) {
    const parsed = proposal.safeParse(input);
    if (!parsed.success) return { error: "This proposal contains unsupported changes." };
    const existingNotes = new Set(before.diagram.notes?.map((n) => n.id));
    const hiddenIds = new Set(before.diagram.nodes.filter((n) => n.hiddenFromAI).map((n) => n.id));
    const protectedData = ({ diagram, offsets }: Saved) => {
        // New notes can be proposed without reading any existing note.
        const notes = diagram.notes?.filter((n) => existingNotes.has(n.id));
        const { protectedParts } = projectDiagram({ ...diagram, notes }, includeExtras);
        return JSON.stringify([protectedParts, diagram.nodes.filter((n) => n.hiddenFromAI).map((n) => offsets[n.id])]);
    };
    const baseline = protectedData(before);
    let saved = before;
    const steps: Step[] = [];
    const skipped: string[] = [];
    const moving = new Set<string>();
    const added = new Map<string, string>();
    for (const change of parsed.data.changes) {
        if (change.action === "addLink" && (hiddenIds.has(change.from) || hiddenIds.has(change.to)))
            return { error: "Cannot link a hidden component." };
        if (change.action === "moveClass" && hiddenIds.has(change.name))
            return { error: "Cannot move a hidden component." };
        if (change.action === "addNote" && change.on && hiddenIds.has(change.on))
            return { error: "Cannot attach a note to a hidden element." };
        // A resumed batch may repeat its last component. Only collapse
        // identical additions, never overwrite a different definition.
        if (change.action === "addClass") {
            const key = change.name.toLowerCase();
            const prior = added.get(key);
            if (prior === JSON.stringify(change)) continue;
            if (prior || saved.diagram.nodes.some((n) => n.id.toLowerCase() === key))
                return { error: `A component named ${change.name} already exists. Edit it instead.` };
            added.set(key, JSON.stringify(change));
            moving.add(change.name);
        } else if (change.action === "moveClass") moving.add(change.name);
        else if (change.action === "deleteClass") {
            moving.delete(change.name);
            added.delete(change.name.toLowerCase());
        } else if (change.action === "editClass" && change.newName) {
            if (
                saved.diagram.nodes.some(
                    (n) => n.id !== change.name && n.id.toLowerCase() === change.newName!.toLowerCase(),
                )
            )
                return { error: "That component name is already in use." };
            if (moving.delete(change.name)) moving.add(change.newName);
            added.delete(change.name.toLowerCase());
        } else if (change.action === "addLink") {
            const existing = saved.diagram.links.find(
                (l) => l.from === change.from && l.to === change.to && l.type === change.type,
            );
            if (existing?.hiddenFromAI) return { error: "Cannot change a hidden link." };
            if (existing && existing.label === change.label) continue;
        }
        const result = applyChanges(saved, [change]);
        const step = result.steps[0]!;
        // A rejected connector adds nothing. Keep reviewing the remaining
        // operations, but never bypass exclusions, failed edits or deletions.
        if (step.error && change.action === "addLink") {
            skipped.push(`${change.from} → ${change.to} (${change.type}). ${step.error}`);
            continue;
        }
        if (step.error) return { error: step.error };
        saved = result.saved;
        if (protectedData(saved) !== baseline)
            return { error: "This edit would affect data excluded from the assistant." };
        steps.push(step);
    }
    if (!steps.length)
        return { error: skipped.length ? skipped.join(" ") : "These connections are already in the diagram." };
    saved = spaceComponents(saved, moving, steps);
    if (!snapshotSchema.safeParse(saved).success)
        return { error: "The proposed diagram exceeds project limits or contains invalid references." };
    return { saved, steps, skipped };
}
