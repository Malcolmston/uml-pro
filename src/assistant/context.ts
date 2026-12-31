import type { Saved } from "@/lib/saved";
import { restrictSnapshot, type Scope, type Snapshot } from "./scope";

export const mentionsIn = (text: string, names: string[]) =>
    names.filter((name) => text.split(`@${name}`).slice(1).some((rest) => !/^[\p{L}\p{N}_$]/u.test(rest)));

// Only the user-selected scope is transmitted. Never include other projects or raw imported files.
export function contextOf({ diagram }: Saved, question: string, scope: Scope = "mentioned", includeNotes = false, includeSource = false): Snapshot {
    return restrictSnapshot({
        scope, includeNotes, includeSource,
        diagram: { nodes:diagram.nodes, hosts:diagram.hosts, links:diagram.links, notes:diagram.notes ?? [] },
    }, question);
}
