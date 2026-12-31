import { expect, test } from "bun:test";
import { demo } from "@/lib/demo";
import { layout } from "@/lib/layout";
import type { Saved } from "@/lib/saved";
import { applyChanges } from "./changes";
import { contextOf, mentionsIn } from "./context";
import type { Change } from "./schema";

const start: Saved = { diagram: demo, offsets: { Item: { x: 30, y: 10 } } };
const run = (...changes: Change[]) => applyChanges(start, changes);
const node = (s: Saved, id: string) => s.diagram.nodes.find((n) => n.id === id);

test("a rename reaches links, types, notes and the position", () => {
    const { saved, steps } = run({ action: "editClass", name: "Item", newName: "Product" });
    expect(steps).toEqual([{ tone: "edit", title: "Rename Item to Product", lines: [] }]);
    expect(node(saved, "Order")!.fields![2]!.type).toBe("List<Product>");
    expect(saved.diagram.links.some((l) => l.to === "Product")).toBe(true);
    expect(saved.diagram.notes![0]!.on).toBe("Product");
    expect(saved.offsets).toEqual({ Product: { x: 30, y: 10 } });
    expect(start.diagram).toBe(demo);
});

test("an edit keeps what it leaves out and shows what it changes", () => {
    const { saved, steps } = run({ action: "editClass", name: "Item", fields: [{ access: "private", name: "price", type: "BigDecimal" }] });
    expect(node(saved, "Item")!.tags).toEqual(["needs review"]);
    expect(steps[0]!.lines).toEqual([
        { sign: "-", text: "- name: String" }, { sign: "-", text: "- price: double" }, { sign: "+", text: "- price: BigDecimal" },
    ]);
});

test("deleting says what goes with it", () => {
    const { saved, steps } = run({ action: "deleteClass", name: "Item" });
    expect(node(saved, "Item")).toBeUndefined();
    expect(saved.diagram.notes).toEqual([]);
    expect(steps[0]!.lines.map((l) => l.text)).toContain("link: Order composition Item");
    expect(steps[0]!.lines.map((l) => l.text)).toContain("error: A price should not be a double");
});

test("a class lands where it is moved to", () => {
    const { saved } = run({ action: "moveClass", name: "Status", x: 700, y: 420 });
    const box = layout(saved.diagram, {}, saved.offsets, 0).boxes.find((b) => b.node.id === "Status")!;
    expect([box.x, box.y]).toEqual([700, 420]);
});

test("later changes can use earlier ones, and a bad one stops nothing", () => {
    const { saved, steps } = run(
        { action: "addClass", name: "Customer", kind: "class", methods: [{ access: "public", name: "buy", type: "void", params: [{ name: "order", type: "Order" }] }] },
        { action: "addLink", from: "Customer", to: "Order", type: "association" },
        { action: "addClass", name: "Order", kind: "class" },
        { action: "addClass", name: "2 bad", kind: "class" },
        { action: "deleteClass", name: "Ghost" },
        { action: "addLink", from: "Order", to: "Item", type: "composition" },
        { action: "editClass", name: "Order", host: "Nowhere" },
        { action: "addHost", name: "Shop", language: "kotlin", classes: ["Customer"] },
        { action: "deleteNote", id: "1" },
    );
    expect(steps.map((s) => !s.error)).toEqual([true, true, false, false, false, false, false, true, true]);
    expect(node(saved, "Customer")!.host).toBe("Shop");
    expect(saved.diagram.links.length).toBe(4);
});

test("the assistant gets only mentioned classes with safe defaults", () => {
    expect(mentionsIn("compare @Order, (@Item) and @Orders", ["Order", "Item", "Status"])).toEqual(["Order", "Item"]);
    const context = contextOf(start, "what does @Order do");
    expect(context.diagram.nodes.map(n=>n.id)).toEqual(["Order"]);
    expect(context.diagram.links).toEqual([]);
    expect(context.diagram.notes).toEqual([]);
    expect(context.includeSource).toBe(false);
});
