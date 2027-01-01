import { layout } from "@/lib/layout";
import { expect, test } from "bun:test";
import { demo } from "@/lib/demo";
import type { Saved } from "@/lib/saved";
import { snapshotSchema } from "@/projects/contracts";
import { reviewProposal } from "./review";
import { contextOf } from "./context";
import { conversation } from "./conversation";
import { makeReadTools } from "./read-tools";

const original: Saved = { diagram: demo, offsets: {} };
const hidden: Saved = {
    diagram: {
        ...demo,
        nodes: demo.nodes.map((n) => (n.id === "Item" ? { ...n, hiddenFromAI: true } : n)),
        links: demo.links.map((l) => (l.to === "Status" ? { ...l, label: "hidden link", hiddenFromAI: true } : l)),
        notes: [...demo.notes!, { id: "2", text: "my secret", hiddenFromAI: true, kind: "note" }],
    },
    offsets: { Item: { x: 4, y: 10 } },
};

test("exclusions persist and apply to the snapshot, relationships, notes and generated code", async () => {
    const saved = snapshotSchema.parse(hidden);
    const context = contextOf(saved, true);
    expect(context.diagram.nodes.length).toBe(3);
    expect(context.diagram.nodes.find((n) => n.id === "Order")?.fields?.map((f) => f.name)).toEqual(["id", "status"]);
    expect(context.diagram.links).toHaveLength(1);
    expect(context.diagram.notes).toEqual([]);
    expect(JSON.stringify(context)).not.toMatch(/Item|hidden link|my secret|price/);
    const source = await makeReadTools(context).get_generated_code.execute!(
        { name: "Order", language: "java" },
        { toolCallId: "x", messages: [], context: {} },
    );
    expect(JSON.stringify(source)).not.toMatch(/Item/);
    expect(JSON.stringify(source)).toContain("Order");
});
test("guessed targets and indirect edits cannot touch excluded data", () => {
    for (const change of [
        { action: "moveClass", name: "Item", x: 100, y: 100 },
        { action: "editClass", name: "Item", stereotype: "object" },
        { action: "deleteLink", from: "Order", to: "Status", type: "association" },
        { action: "deleteClass", name: "Order" },
        { action: "editClass", name: "Order", fields: [] },
        { action: "deleteNote", id: "2" },
        { action: "addNote", on: "Item", kind: "note", text: "hidden" },
        { action: "addLink", from: "Item", to: "Status", type: "association" },
        { action: "runCode", code: "test" },
    ])
        expect(reviewProposal(hidden, { changes: [change] }, true).saved).toBeUndefined();
    expect(
        reviewProposal(original, { changes: [{ action: "addNote", on: "Order", kind: "note", text: "New" }] }, false)
            .saved?.diagram.notes,
    ).toHaveLength(2);
    expect(reviewProposal(original, { changes: [{ action: "deleteNote", id: "1" }] }, false).saved).toBeUndefined();
});
test("custom UML elements and connections apply atomically and validate for cloud sync", () => {
    const changes = [
        { action: "addClass", name: "Events", kind: "class", stereotype: "queue" },
        { action: "addLink", from: "Order", to: "Events", type: "dependency" },
    ];
    const result = reviewProposal(hidden, { changes }, false);
    expect(result.error).toBeUndefined();
    expect(snapshotSchema.parse(result.saved).diagram.nodes.at(-1)?.stereotype).toBe("queue");
    expect(result.steps?.[0]?.lines.map((l) => l.text)).toContain("stereotype: queue");
    expect(
        reviewProposal(original, { changes: [...changes, { action: "deleteClass", name: "Ghost" }] }, true).saved,
    ).toBeUndefined();
    expect(original.diagram.nodes).toHaveLength(4);
});
test("clarifying questions persist as text only", () => {
    const result = conversation([
        { id: "1", role: "user", parts: [{ type: "text", text: "Add messaging" }] },
        {
            id: "2",
            role: "assistant",
            parts: [
                {
                    type: "tool-inspect_class",
                    state: "output-available",
                    toolCallId: "a",
                    input: { name: "Order" },
                    output: "private data",
                },
                {
                    type: "tool-ask_question",
                    state: "input-available",
                    toolCallId: "b",
                    input: { question: "Which pattern?", choices: ["Queue", "Stream"] },
                },
            ],
        },
        { id: "3", role: "user", parts: [{ type: "text", text: "Queue" }] },
    ]);
    expect(result.history.map((h) => h.text)).toEqual(["Add messaging", "Which pattern?\nQueue\nStream"]);
    expect(JSON.stringify(result)).not.toContain("private data");
});

test("a repeated component or connector is shown only once, with separate positions", () => {
    const start: Saved = { diagram: { nodes: [], hosts: [], links: [], notes: [] }, offsets: {} };
    const widget = { action: "addClass", name: "Widget", kind: "class" };
    const edge = { action: "addLink", from: "Widget", to: "View", type: "association" };
    const result = reviewProposal(
        start,
        {
            changes: [
                widget,
                { ...widget, name: "View" },
                widget,
                edge,
                edge,
                { action: "moveClass", name: "Widget", x: 50, y: 50 },
                { action: "moveClass", name: "View", x: 50, y: 50 },
            ],
        },
        false,
    );
    expect(result.saved?.diagram.nodes).toHaveLength(2);
    expect(result.saved?.diagram.links).toHaveLength(1);
    const [a, b] = layout(result.saved!.diagram, {}, result.saved!.offsets, 0).boxes;
    expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
    expect(reviewProposal(start, { changes: [widget, { ...widget, name: "widget" }] }, false).saved).toBeUndefined();
});

test("an unsupported self-link in an 85-change draft leaves 84 reviewable edits", () => {
    const start: Saved = { diagram: { nodes: [], hosts: [], links: [], notes: [] }, offsets: {} };
    const classes = Array.from({ length: 43 }, (_, i) => ({ action: "addClass", name: "Part" + i, kind: "class" }));
    const links = Array.from({ length: 42 }, (_, i) => ({
        action: "addLink",
        type: "association",
        from: "Part" + i,
        to: "Part" + (i === 14 ? i : i + 1),
    }));
    const result = reviewProposal(start, { changes: [...classes, ...links] }, false);
    expect(result.steps).toHaveLength(84);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped?.[0]).toContain("Part14 → Part14");
    const diagram = snapshotSchema.parse(result.saved).diagram;
    expect(diagram.nodes).toHaveLength(43);
    expect(diagram.links).toHaveLength(41);
    expect(diagram.links.every((l) => l.from !== l.to)).toBe(true);
    expect(diagram.links.at(-1)?.to).toBe("Part42");
    expect(start.diagram.nodes).toHaveLength(0);
});

test("rejected connectors can be skipped without allowing empty, destructive or hidden edits", () => {
    const rejected = { action: "addLink", from: "Order", to: "Missing", type: "association" };
    const add = { action: "addClass", name: "Receipt", kind: "class" };
    const review = (changes: unknown[]) => reviewProposal(hidden, { changes }, true);
    expect(review([rejected]).saved).toBeUndefined();
    expect(review([rejected]).error).toContain("Missing");
    expect(review([rejected, add]).saved?.diagram.nodes.at(-1)?.id).toBe("Receipt");
    expect(review([add, rejected, { ...rejected, to: "Item" }]).saved).toBeUndefined();
    expect(review([add, rejected, { ...rejected, to: "Status" }]).saved).toBeUndefined();
    expect(review([add, rejected, { ...rejected, to: "Status", action: "deleteLink" }]).saved).toBeUndefined();
    expect(review([add, rejected, { ...rejected, action: "deleteLink" }]).saved).toBeUndefined();
});
