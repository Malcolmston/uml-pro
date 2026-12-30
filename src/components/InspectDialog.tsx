import { languageById } from "@/lib/languages";
import { accessorsOf, constructorsOf, languageOf, type Diagram, type UmlNode } from "@/lib/uml";
import { Dialog } from "./Dialog";
import { Button } from "./ui/button";

export function InspectDialog({ node, diagram, onClose }: { node: UmlNode; diagram: Diagram; onClose: () => void }) {
    const language = languageOf(node, diagram.hosts);
    const related = diagram.links.filter((l) => l.from === node.id || l.to === node.id);
    const facts = {
        Kind: node.kind,
        Language: languageById(language).label,
        Host: node.host ?? "none",
        Package: node.package ?? "none",
        Tags: node.tags?.join(", ") || "none",
        Constants: node.constants?.length ?? 0,
        Fields: node.fields?.length ?? 0,
        Constructors: constructorsOf(node, language, diagram).length,
        "Getters and setters": Object.values(accessorsOf(node, language)).flat().length,
        Methods: node.methods?.length ?? 0,
        Relationships: related.map((l) => `${l.from} → ${l.to} (${l.label && l.label !== l.type ? `${l.type}: ${l.label}` : l.type})`).join("\n") || "none",
    };

    return (
        <Dialog title={node.id} onClose={onClose}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                {Object.entries(facts).map(([label, value]) => (
                    <div key={label} className="contents">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="whitespace-pre-line">{value}</dd>
                    </div>
                ))}
            </dl>
            <div className="mt-4 flex justify-end"><Button onClick={onClose}>Close</Button></div>
        </Dialog>
    );
}
