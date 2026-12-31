import { test, expect } from "bun:test";
import { PLANS } from "../billing/plans";
import { formatBytes, storageLimits, privateLimit, checkCapacity, LimitError, type WorkspaceUsage } from "./limits";
import { projectCommand, blankSnapshot } from "./contracts";

test("storage tiers and private project limits are independent of credit usage", () => {
    expect(PLANS.map((p) => formatBytes(storageLimits[p]))).toEqual([
        "100 MB",
        "1 GB",
        "100 GB",
        "1 TB",
        "5 TB",
        "Unlimited",
    ]);
    expect(PLANS.map(privateLimit)).toEqual([5, null, null, null, null, null]);
});
test("capacity permits exact fits and shrinking while over the limit", () => {
    const free: WorkspaceUsage = { plan: 0, bytes: 990, limit: 1000, privateCount: 5, privateLimit: 5, publicCount: 7 };
    expect(() => checkCapacity(free, 10, false)).not.toThrow();
    expect(() => checkCapacity(free, 11, false)).toThrow(LimitError);
    expect(() => checkCapacity(free, 0, true)).toThrow(LimitError);
    expect(() => checkCapacity({ ...free, bytes: 1100 }, -15, false)).not.toThrow();
    expect(() => checkCapacity({ ...free, privateCount: 6 }, 0, false)).not.toThrow();
    expect(() => checkCapacity({ ...free, limit: null, privateLimit: null }, 5e12, true)).not.toThrow();
});
test("public visibility needs an explicit boolean, ownership and quota are server controlled", () => {
    const input = {
        action: "create",
        name: "Test",
        clientId: "new",
        description: "",
        snapshot: blankSnapshot,
        plan: 1000,
        owner_id: "other",
    };
    const value = projectCommand.parse(input);
    expect(value).not.toHaveProperty("owner_id");
    expect(value).not.toHaveProperty("plan");
    expect(value).not.toHaveProperty("listed");
    expect(projectCommand.safeParse({ ...input, listed: "false" }).success).toBe(false);
    expect(projectCommand.safeParse({ action: "visibility", listed: true, id: crypto.randomUUID() }).success).toBe(
        false,
    );
});
