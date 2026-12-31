import type { Saved } from "@/lib/saved";
import { snapshotSchema } from "@/projects/contracts";
import { applyChanges } from "./changes";
import { proposal } from "./schema";
import { projectDiagram } from "./scope";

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
    const steps = [];
    for (const change of parsed.data.changes) {
        if (change.action === "addNote" && change.on && hiddenIds.has(change.on))
            return { error: "Cannot attach a note to a hidden element." };
        const result = applyChanges(saved, [change]);
        const step = result.steps[0]!;
        if (step.error) return { error: step.error };
        saved = result.saved;
        if (protectedData(saved) !== baseline)
            return { error: "This edit would affect data excluded from the assistant." };
        steps.push(step);
    }
    if (!snapshotSchema.safeParse(saved).success)
        return { error: "The proposed diagram exceeds project limits or contains invalid references." };
    return { saved, steps };
}
