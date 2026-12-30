import { expect, test } from "bun:test";
import { generateCode, LANGUAGES } from ".";
import type { Diagram, Member } from "../uml";

test("a class named like a built-in type keeps its name", () => {
    const diagram: Diagram = {
        hosts: [], links: [],
        nodes: [
            { id: "Path", kind: "class", level: 0 },
            { id: "Route", kind: "class", level: 0, fields: [{ access: "public", name: "path", type: "Path" }] },
        ],
    };
    for (const { id } of LANGUAGES.filter((l) => l.id !== "ruby" && l.id !== "javascript")) {
        const code = generateCode(diagram.nodes[1]!, diagram, id);
        expect(code).toContain("Path");
        expect(code).not.toContain("__own");
        expect(code).not.toContain("java.nio");
    }
});

test("odd member names are quoted or cleaned up", () => {
    const diagram: Diagram = {
        hosts: [], links: [],
        nodes: [{
            id: "Link", kind: "class", level: 0, package: "a.b-c",
            fields: [{ access: "public", name: "aria-label", type: "String" }],
            methods: [{ access: "public", name: "valid?", type: "boolean", params: [] }],
        }],
    };
    const code = Object.fromEntries(LANGUAGES.map(({ id }) => [id, generateCode(diagram.nodes[0]!, diagram, id)]));
    expect(code.java).toContain("package a.b_c;");
    expect(code.java).toContain("String ariaLabel;");
    expect(code.java).toContain("boolean isValid()");
    expect(code.kotlin).toContain("`aria-label`");
    expect(code.typescript).toContain('"aria-label": string;');
    expect(code.ruby).toContain("def valid?");
});

test("related classes agree on the names of overloads", () => {
    const run = (name: string): Member => ({ access: "public", name: "run", type: "void", params: [{ name, type: name === "text" ? "String" : "int" }] });
    const diagram: Diagram = {
        hosts: [], links: [{ from: "Child", to: "Parent", type: "extends" }],
        nodes: [
            { id: "Parent", kind: "class", level: 0, methods: [run("text")] },
            { id: "Child", kind: "class", level: 1, methods: [run("times"), run("text")] },
        ],
    };
    const code = generateCode(diagram.nodes[1]!, diagram, "typescript");
    expect(code).toContain("run(text: string)");
    expect(code).toContain("run2(times: number)");
});
