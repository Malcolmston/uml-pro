import { expect, test } from "bun:test";
import { importCode } from "./importers";
import { generateCode } from "./languages";
import { memberText } from "./members";
import type { Diagram, Member } from "./uml";

const send: Member = {
    access: "public", name: "send", type: "void", mods: ["async", "synchronized"],
    params: [{ name: "text", type: "String", mods: ["final"] }, { name: "to", type: "String", mods: ["ref"] }],
};
const diagram: Diagram = {
    hosts: [], links: [],
    nodes: [{ id: "Mail", kind: "class", level: 0, methods: [send], fields: [{ access: "private", name: "size", type: "int", mods: ["volatile", "readonly"] }] }],
};

test("every modifier is in the diagram", () => {
    expect(memberText(send)).toBe("+ async synchronized send(final text: String, ref to: String): void");
});

test("Java gets only the modifiers it knows, and they come back", async () => {
    const code = generateCode(diagram.nodes[0]!, diagram, "java");
    expect(code).toContain("public synchronized void send(final String text, String to)");
    expect(code).toContain("private volatile int size;");
    const { diagram: back } = await importCode([{ language: "java", code }], { hosts: [], nodes: [], links: [] });
    expect(back.nodes[0]!.methods![0]!.params).toEqual([{ name: "text", type: "String", mods: ["final"] }, { name: "to", type: "String" }]);
});
