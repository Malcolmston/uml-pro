import type { Plan } from "../billing/plans";

// Decimal units match the storage labels used on pricing and in the workspace.
const MB = 1_000_000,
    GB = 1000 * MB,
    TB = 1000 * GB;
export const storageLimits: Record<Plan, number | null> = {
    0: 100 * MB,
    20: GB,
    100: 100 * GB,
    200: TB,
    500: 5 * TB,
    1000: null,
};
export const privateLimit = (plan: Plan) => (plan === 0 ? 5 : null);
export type WorkspaceUsage = {
    plan: Plan;
    bytes: number;
    limit: number | null;
    privateCount: number;
    privateLimit: number | null;
    publicCount: number;
};
export function formatBytes(bytes: number | null) {
    if (bytes === null) return "Unlimited";
    for (const [size, unit] of [
        [TB, "TB"],
        [GB, "GB"],
        [MB, "MB"],
        [1000, "KB"],
        [1, "B"],
    ] as const) {
        if (bytes >= size) return (bytes / size).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + unit;
    }
    return "0 B";
}
export const fullPrivate = (usage?: WorkspaceUsage) =>
    !!usage && usage.privateLimit !== null && usage.privateCount >= usage.privateLimit;
export class LimitError extends Error {}
export function checkCapacity(usage: WorkspaceUsage, addedBytes: number, additionalPrivate: boolean) {
    if (additionalPrivate && fullPrivate(usage))
        throw new LimitError(
            "Free includes five private projects. Free up a private slot, choose Public for a new project, or upgrade.",
        );
    if (addedBytes > 0 && usage.limit !== null && usage.bytes + addedBytes > usage.limit)
        throw new LimitError("Cloud storage is full. Remove a project or upgrade to save more data.");
}
