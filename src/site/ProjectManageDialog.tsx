import { fullPrivate, type WorkspaceUsage } from "@/projects/limits";
import { Choice } from "@/components/ui/select";
import { useEffect, useState, type FormEvent } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getHistory, getMembers, projectAction } from "@/projects/client";
import type { CloudProject, Version, Collaborator } from "@/projects/contracts";
export function ProjectManageDialog({
    project,
    usage,
    onClose,
    onChanged,
}: {
    project: CloudProject;
    usage?: WorkspaceUsage;
    onClose: () => void;
    onChanged: () => void;
}) {
    const [listed, setListed] = useState(!!project.listed),
        [rev, setRev] = useState(project.revision);
    const [versions, setVersions] = useState<Version[]>([]),
        [members, setMembers] = useState<Collaborator[]>([]),
        [published, setPublished] = useState(!!project.published),
        [url, setUrl] = useState(""),
        [username, setUsername] = useState(""),
        [role, setRole] = useState<"viewer" | "editor">("viewer"),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false);
    async function refresh() {
        const [v, m] = await Promise.all([getHistory(project.id), getMembers(project.id)]);
        setVersions(v);
        setMembers(m.members);
        setPublished(m.published);
        setListed(m.listed);
        setRev(m.revision);
    }
    useEffect(() => {
        void refresh().catch((e) => setError(e.message));
    }, [project.id]);
    async function run(fn: () => Promise<void>) {
        setBusy(true);
        setError("");
        try {
            await fn();
            await refresh();
            onChanged();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Request failed.");
        } finally {
            setBusy(false);
        }
    }
    function invite(e: FormEvent) {
        e.preventDefault();
        void run(async () => {
            await projectAction({ action: "invite", id: project.id, username, role });
            setUsername("");
        });
    }
    return (
        <Dialog title={"Sharing and history — " + project.name} size="medium" onClose={onClose}>
            <div className="grid gap-5">
                <section className="grid gap-2">
                    <h3 className="font-semibold">Project visibility</h3>
                    <p className="text-sm text-slate-600">
                        {listed
                            ? "Public · Anyone can see the current diagram, notes, your username and future edits in the gallery. Members can fork a copy."
                            : published
                              ? "Unlisted · Anyone with the link can read the diagram. This uses a private slot."
                              : "Private · Only you and invited collaborators have access."}
                    </p>
                    <div className="flex gap-2 flex-wrap">
                        {listed && (
                            <a
                                href={"/gallery?id=" + project.id}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm underline self-center"
                            >
                                View in gallery ↗
                            </a>
                        )}
                        <Button
                            disabled={busy || (listed && fullPrivate(usage))}
                            variant={listed ? "outline" : "default"}
                            onClick={() => {
                                if (
                                    !confirm(
                                        listed
                                            ? "Remove this project from the gallery and disable its sharing link? Invited collaborators keep access. Existing forks remain independent."
                                            : "Publish your username, project details, current diagram, notes and future edits in the public gallery? Members can keep independent forks.",
                                    )
                                )
                                    return;
                                void run(async () => {
                                    await projectAction({
                                        action: "visibility",
                                        id: project.id,
                                        listed: !listed,
                                        revision: rev,
                                    });
                                    if (listed) setUrl("");
                                });
                            }}
                        >
                            {listed ? "Make private" : "Publish to gallery"}
                        </Button>
                    </div>
                    {listed && fullPrivate(usage) && (
                        <p className="text-sm text-slate-600">
                            Free up a private slot or{" "}
                            <a href="/account#billing" className="underline">
                                upgrade
                            </a>{" "}
                            to make this project private. Deleting the project also removes it from the gallery.
                        </p>
                    )}
                </section>
                <p role="alert" className="text-sm text-red-700 empty:hidden">
                    {error}
                </p>
                <section className="grid gap-2">
                    <h3 className="font-semibold">Collaborators</h3>
                    <p className="text-sm text-slate-600">
                        Invite an existing UML Pro username. Viewers can read the current diagram; editors can update
                        it. Only you can manage members and history.
                    </p>
                    <form onSubmit={invite} className="flex flex-wrap gap-2">
                        <Input
                            aria-label="Username to invite"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Username"
                            required
                            pattern="[A-Za-z0-9_]{3,30}"
                            className="flex-1"
                        />
                        <Choice
                            aria-label="Access"
                            className="w-auto rounded-md border px-2"
                            value={role}
                            onValueChange={(selected) => setRole(selected as typeof role)}
                        >
                            <option value="viewer">Viewer</option>
                            <option value="editor">Editor</option>
                        </Choice>
                        <Button disabled={busy}>Invite</Button>
                    </form>
                    {members.map((m) => (
                        <div key={m.username} className="flex items-center justify-between border-b py-2">
                            <span>
                                {m.username} · {m.role}
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                    void run(async () => {
                                        await projectAction({ action: "revoke", id: project.id, username: m.username });
                                    })
                                }
                            >
                                Revoke
                            </Button>
                        </div>
                    ))}
                </section>
                <section className="grid gap-2">
                    <h3 className="font-semibold">Sharing link</h3>
                    <p className="text-sm text-slate-600">
                        {published ? "Anyone with the link can see the current diagram." : "No sharing link is active."}{" "}
                        {listed
                            ? "Disabling a link does not remove a gallery listing."
                            : "Links are read-only and do not list the project in the gallery."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            disabled={busy}
                            onClick={() => {
                                if (
                                    confirm(
                                        "Anyone with the link can read this project, including future changes. Create a new link?",
                                    )
                                )
                                    void run(async () => {
                                        const r = await projectAction<{ token: string }>({
                                            action: "publish",
                                            id: project.id,
                                        });
                                        setUrl(location.origin + "/share#" + r.token);
                                    });
                            }}
                        >
                            {published ? "Replace link" : "Create link"}
                        </Button>
                        {published && (
                            <Button
                                disabled={busy}
                                variant="outline"
                                onClick={() =>
                                    void run(async () => {
                                        await projectAction({ action: "unpublish", id: project.id });
                                        setUrl("");
                                    })
                                }
                            >
                                Disable public link
                            </Button>
                        )}
                    </div>
                    {url && (
                        <div className="flex items-center gap-2">
                            <Input readOnly value={url} aria-label="Public sharing link" />
                            <Button
                                variant="outline"
                                onClick={() =>
                                    void navigator.clipboard
                                        .writeText(url)
                                        .catch(() => setError("Copy the link manually."))
                                }
                            >
                                Copy
                            </Button>
                        </div>
                    )}
                </section>
                <section className="grid gap-2">
                    <h3 className="font-semibold">Version history</h3>
                    <p className="text-sm text-slate-600">
                        The latest 30 saved versions. Restoring creates a new version.
                    </p>
                    {versions.map((v) => (
                        <div key={v.revision} className="flex items-center justify-between gap-2 border-b py-2 text-sm">
                            <span>
                                Version {v.revision} · {new Date(v.createdAt).toLocaleString()}
                            </span>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy || v.revision === rev}
                                onClick={() => {
                                    if (
                                        confirm(
                                            listed
                                                ? "Restore this version and make it visible to everyone in the gallery?"
                                                : "Restore this saved version? Your current version remains in history.",
                                        )
                                    )
                                        void run(async () => {
                                            await projectAction({
                                                action: "restore",
                                                id: project.id,
                                                revision: rev,
                                                version: v.revision,
                                            });
                                        });
                                }}
                            >
                                Restore
                            </Button>
                        </div>
                    ))}
                </section>
            </div>
        </Dialog>
    );
}
