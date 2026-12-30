import type { Diagram } from "@/lib/uml";
import { DiagramPicture } from "./DiagramPicture";

// "within" is the diagram as it would be after saving; only the classes in "show" are drawn
type Props = { within: Diagram; show: string[]; notes?: Diagram["notes"]; empty?: string };

export function Preview({ within, show, notes = [], empty }: Props) {
    const nodes = within.nodes.filter((n) => show.includes(n.id));

    return (
        <section aria-label="Preview">
            <h3 className="mb-1.5 text-sm font-medium">Preview</h3>
            <div className="diagram-grid flex min-h-24 items-center justify-center overflow-hidden rounded-md border p-2">
                {nodes.length || notes.length
                    ? <DiagramPicture diagram={{ hosts: within.hosts, nodes, links: [], notes }} within={within} className="max-h-44 max-w-full" />
                    : <p className="text-sm text-muted-foreground">{empty}</p>}
            </div>
        </section>
    );
}
