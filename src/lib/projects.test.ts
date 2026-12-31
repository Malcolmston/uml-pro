import { expect, test } from "bun:test";
import { keyOf, projectListKey } from "./projects";

test("account storage keys do not overlap with other accounts, demo or legacy projects", () => {
    const a = "alice", b = "bob", id = "first";
    expect(projectListKey(a)).not.toBe(projectListKey(b));
    expect(keyOf(a, id)).not.toBe(keyOf(b, id));
    expect(keyOf(a, id)).not.toBe("uml-pro:diagram");
    expect(keyOf(a, "demo")).not.toBe("uml-pro:demo");
    expect(keyOf("a:project", "b")).not.toBe(keyOf("a", "project:b"));
    expect(() => keyOf("", id)).toThrow();
});
