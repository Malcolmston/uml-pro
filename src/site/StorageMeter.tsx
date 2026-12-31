import { formatBytes, type WorkspaceUsage } from "@/projects/limits";

export function StorageMeter({ usage: u }: { usage: WorkspaceUsage }) {
    const over = u.limit !== null && u.bytes >= u.limit;
    return (
        <div className="storage-meter">
            <div>
                <div className="storage-copy">
                    <strong>Cloud storage</strong>
                    <span>
                        {formatBytes(u.bytes)} {u.limit === null ? "used · Unlimited" : "of " + formatBytes(u.limit)}
                    </span>
                </div>
                {u.limit !== null && (
                    <progress
                        aria-label="Cloud storage used"
                        value={Math.min(u.bytes, u.limit)}
                        max={Math.max(1, u.limit)}
                    />
                )}
            </div>
            <div>
                <div className="storage-copy">
                    <strong>Private projects</strong>
                    <span>
                        {u.privateCount} {u.privateLimit === null ? "· Unlimited" : "of " + u.privateLimit}
                    </span>
                </div>
                {u.privateLimit !== null && (
                    <progress
                        aria-label="Private projects used"
                        value={Math.min(u.privateCount, u.privateLimit)}
                        max={u.privateLimit}
                    />
                )}
            </div>
            {over && (
                <p role="status">
                    Storage full. Remove a project or <a href="/account#billing">upgrade your plan</a> to save more.
                </p>
            )}
            {u.privateLimit !== null && u.privateCount >= u.privateLimit && (
                <p>
                    All private slots are in use. Create a public project or{" "}
                    <a href="/account#billing">upgrade for unlimited private projects</a>.
                </p>
            )}
        </div>
    );
}
