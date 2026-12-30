import { expect, test } from "bun:test";
import { importCode } from "./importers";
import { generateCode, LANGUAGES } from "./languages";
import { snake } from "./languages/context";
import { sample } from "./sample.fixture";
import type { Diagram, LanguageId } from "./uml";

const empty: Diagram = { hosts: [], nodes: [], links: [] };
// what a language has no way to write down
const NO_TYPES: LanguageId[] = ["ruby", "javascript"];
const plain = (name: string) => snake(name).replace(/_$/, "");

// writes the sample out as code, reads it back, and compares
for (const { id: language, label } of LANGUAGES) {
    test(`${label} survives a round trip`, async () => {
        const sources = sample.nodes.map((n) => ({ language, code: generateCode(n, sample, language) }));
        const { diagram } = await importCode(sources, empty);
        const byId = (id: string) => diagram.nodes.find((n) => n.id === id);

        expect(diagram.nodes.map((n) => n.id).sort()).toEqual(sample.nodes.map((n) => n.id).sort());
        expect(diagram.hosts).toEqual([{ id: label, language, level: 0 }]);
        expect(byId("Role")!.kind).toBe("enum");
        expect(byId("Role")!.constants!.map((c) => snake(c).toUpperCase())).toEqual(["ADMIN", "TEAM_LEAD"]);

        for (const node of sample.nodes.filter((n) => n.kind !== "enum")) {
            const back = byId(node.id)!;
            if (node.kind === "interface" && language !== "javascript") expect(back.kind).toBe("interface");
            const fields = back.fields!.map((f) => plain(f.name));
            for (const f of node.fields ?? []) {
                if (f.mods?.includes("static") && language === "go") continue; // package variables in Go
                expect(fields).toContain(plain(f.name));
            }
            const methods = back.methods!.map((m) => plain(m.name).replace(/\d$/, ""));
            for (const m of node.methods ?? []) {
                if (m.mods?.includes("static") && language === "go") continue;
                expect(methods).toContain(plain(m.name));
            }
        }
        if (!NO_TYPES.includes(language)) {
            const reports = byId("Employee")!.fields!.find((f) => f.name === "reports")!;
            expect(reports.type).toBe("List<Employee>");
            const scores = byId("Employee")!.fields!.find((f) => f.name === "scores")!;
            expect(scores.type).toBe(language === "typescript" ? "Map<String, Double>" : "Map<String, Integer>"); // TypeScript only has "number"
            const pay = byId("Employee")!.methods!.find((m) => m.name === "pay")!;
            expect(pay.params!.map((p) => [p.name, p.type])).toEqual([["amount", "double"], ["role", "Role"]]);
            expect(pay.type).toBe("boolean");
        }
        for (const link of sample.links.filter((l) => l.type === "extends" || l.type === "implements")) {
            if (language === "javascript" && link.to !== "Person" && link.to !== "Employee" && link.from === "Payable") continue;
            expect(diagram.links).toContainEqual(expect.objectContaining({ from: link.from, to: link.to }));
        }
    });
}
