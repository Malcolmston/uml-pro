import type { Saved } from "@/lib/saved";
import { projectDiagram, type Snapshot } from "./scope";
export { mentionsIn } from "./scope";

export function contextOf({ diagram }: Saved, includeExtras = false): Snapshot {
    return {
        scope: "diagram", includeNotes: includeExtras, includeSource: includeExtras,
        diagram: projectDiagram(diagram, includeExtras).visible,
    };
}
