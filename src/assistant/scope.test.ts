import { expect, test } from "bun:test";
import { restrictSnapshot, type Snapshot } from "./scope";
import { makeReadTools } from "./read-tools";
test("mentioned scope excludes unshared classes, links, notes and source by default", () => {
    const snapshot: Snapshot = {
        scope: "mentioned",
        includeNotes: false,
        includeSource: false,
        diagram: {
            nodes: [
                { id: "Visible", kind: "class", level: 0 },
                { id: "Hidden", kind: "class", level: 0 },
            ],
            links: [{ from: "Visible", to: "Hidden", type: "association" }],
            hosts: [],
            notes: [{ id: "1", kind: "note", on: "Visible", text: "Private note" }],
        },
    };
    const scoped = restrictSnapshot(snapshot, "Review @Visible");
    expect(scoped.diagram.nodes.map((n) => n.id)).toEqual(["Visible"]);
    expect(scoped.diagram.links).toEqual([]);
    expect(scoped.diagram.notes).toEqual([]);
    expect(Object.keys(makeReadTools(scoped)).sort()).toEqual([
        "get_generated_code",
        "inspect_class",
        "inspect_layout",
        "list_classes",
        "list_notes",
        "list_relationships",
    ]);
    expect(restrictSnapshot({ ...snapshot, scope: "none" }, "@Visible").diagram.nodes).toEqual([]);
});
