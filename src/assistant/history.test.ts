import { expect, test } from "bun:test";
import { blankSnapshot } from "@/projects/contracts";
import { conversation } from "./conversation";
import { fingerprint, restoreChat, type SavedTurn } from "./history";
import { reviewProposal } from "./review";

const turn: SavedTurn = {
    id: crypto.randomUUID(),
    prompt: "Create a customer class",
    answer: "Here is my proposal.",
    base: "same",
    scope: "current",
    question: null,
    changes: [{ action: "addClass", kind: "class", name: "Customer" }],
    complete: true,
};
test("a recovered draft can be reviewed once against the same diagram", async () => {
    expect(await fingerprint({ offsets: {}, diagram: blankSnapshot.diagram })).toBe(await fingerprint(blankSnapshot));
    expect(await fingerprint({ ...blankSnapshot, offsets: { A: { x: 4, y: 0 } } })).not.toBe(
        await fingerprint(blankSnapshot),
    );
    const { messages } = restoreChat([turn], "current", "same");
    const p = messages[1]?.parts.at(-1);
    if (p?.type !== "tool-propose_changes" || p.state !== "input-available") throw Error("missing proposal");
    expect(reviewProposal(blankSnapshot, p.input, false).saved?.diagram.nodes[0]?.id).toBe("Customer");
    const stale = restoreChat([turn], "current", "updated");
    expect(JSON.stringify(stale)).not.toContain("tool-propose_changes");
    expect(stale.readOnly).toBe(false);
});
test("privacy changes make saved history read-only and interrupted turns retain the prompt", () => {
    const restricted = restoreChat([turn], "different", "same");
    expect(restricted.readOnly).toBe(true);
    expect(JSON.stringify(restricted)).not.toContain("tool-propose_changes");
    const partial = restoreChat([{ ...turn, complete: false }], "current", "same");
    expect(JSON.stringify(partial.messages)).toContain(turn.prompt);
    expect(JSON.stringify(partial.messages)).not.toContain("tool-propose_changes");
});
test("clarifications reopen and previous edits are not sent on follow-ups", () => {
    const follow = {
        ...turn,
        id: crypto.randomUUID(),
        prompt: "Add payment",
        answer: "",
        changes: [],
        question: { question: "Which method?", choices: ["Card", "Cash"] },
    };
    const { messages } = restoreChat([turn, follow], "current", "same");
    expect(messages.at(-1)?.parts[0]?.type).toBe("tool-ask_question");
    const result = conversation([...messages, { role: "user", id: "next", parts: [{ type: "text", text: "Card" }] }]);
    expect(result.history.at(-1)?.text).toContain("Which method?");
    expect(JSON.stringify(result)).not.toContain("addClass");
});
