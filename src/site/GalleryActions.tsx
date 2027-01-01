import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCodeFork, faStar } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { projectAction, ProjectError, storageUsage } from "@/projects/client";
import type { GalleryProject, StarState } from "@/projects/contracts";
import type { WorkspaceUsage } from "@/projects/limits";
import { ProjectDialog } from "./ProjectDialog";
import { signInPath } from "./post-signin";

export function GalleryActions({ project, onStar }: { project: GalleryProject; onStar: (state: StarState) => void }) {
    const [fork, setFork] = useState<{ clientId: string; usage: WorkspaceUsage }>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const run = async (action: () => Promise<void>) => {
        if (busy) return;
        setError("");
        setBusy(true);
        try {
            await action();
        } catch (e) {
            if (e instanceof ProjectError && e.status === 401) location.assign(signInPath("/gallery?id=" + project.id));
            else setError(e instanceof ProjectError ? e.message : "Couldn’t connect. Try again.");
        } finally {
            setBusy(false);
        }
    };
    const { id, revision, starred, stars, forks } = project;
    return (
        <>
            <div className="gallery-actions">
                <button
                    data-action={starred?"unstar":"star"}
                    aria-pressed={starred}
                    disabled={busy}
                    title={starred ? "Remove star" : "Star this project"}
                    onClick={() =>
                        void run(async () =>
                            onStar(await projectAction<StarState>({ action: "star", id, starred: !starred })),
                        )
                    }
                >
                    <FontAwesomeIcon icon={faStar} /> {starred ? "Starred" : "Star"} <span>{stars}</span>
                </button>
                <button
                    disabled={busy}
                    data-action="fork"
                    title={"Create an independent copy · " + forks + " public forks"}
                    onClick={() =>
                        void run(async () => setFork({ clientId: crypto.randomUUID(), usage: await storageUsage() }))
                    }
                >
                    <FontAwesomeIcon icon={faCodeFork} /> Fork <span>{forks}</span>
                </button>
            </div>
            {!fork && error && (
                <p role="alert" className="px-4 pb-3 text-sm text-red-700">
                    {error}
                </p>
            )}
            {fork && (
                <ProjectDialog
                    fork={project}
                    busy={busy}
                    problem={error}
                    usage={fork.usage}
                    onClose={() => {
                        if (!busy) {
                            setFork(undefined);
                            setError("");
                        }
                    }}
                    onSave={({ name, description }, listed) =>
                        void run(async () => {
                            const copy = await projectAction({
                                action: "fork",
                                id,
                                revision,
                                name,
                                description,
                                listed,
                                clientId: fork.clientId,
                            });
                            location.assign("/editor?project=" + copy.id);
                        })
                    }
                />
            )}
        </>
    );
}
