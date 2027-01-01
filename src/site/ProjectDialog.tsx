import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Dialog } from "@/components/Dialog";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { newProject, type Project } from "@/lib/projects";
import { fullPrivate, type WorkspaceUsage } from "@/projects/limits";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLock, faGlobe } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";

type Props = {
    assistant?: boolean;
    project?: Project;
    fork?: { name: string; description: string };
    usage?: WorkspaceUsage;
    busy: boolean;
    problem: string;
    onSave: (project: Project, listed: boolean, assistant?: boolean) => void;
    onClose: () => void;
};

export function ProjectDialog({ project, fork, usage, busy, problem, onSave, onClose, assistant }: Props) {
    const [draft] = useState(
        () =>
            project ??
            newProject(fork ? ("Fork of " + fork.name).slice(0, 80) : "Untitled project", fork?.description ?? ""),
    );
    const [name, setName] = useState(draft.name);
    const [description, setDescription] = useState(draft.description);
    const descriptionBox = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        const box = descriptionBox.current!;
        const resize = () => {
            box.style.height = "auto";
            box.style.height = box.scrollHeight + box.offsetHeight - box.clientHeight + "px";
        };
        resize();
        window.addEventListener("resize", resize);
        return () => window.removeEventListener("resize", resize);
    }, [description]);
    const [error, setError] = useState("");
    const [listed, setListed] = useState(false);
    const full = !project && fullPrivate(usage);
    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return setError("Give the project a name.");
        if (busy || (full && !listed)) return;
        onSave({ ...draft, name: name.trim(), description: description.trim() }, listed, assistant);
    };
    return (
        <Dialog
            title={project ? "Edit project" : fork ? "Fork project" : assistant ? "Build with AI" : "New project"}
            onClose={onClose}
        >
            <form onSubmit={save} className="grid gap-4">
                {assistant && (
                    <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-950">
                        The editor will open with your description ready to edit. Nothing is sent to AI until you press
                        Send.
                    </p>
                )}
                {fork && (
                    <p className="text-sm text-slate-600">
                        Create an independent copy of <strong>{fork.name}</strong> in your workspace. Changes to your
                        fork won’t affect the original.
                    </p>
                )}
                <Field label="Name">
                    <Input
                        value={name}
                        maxLength={80}
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Field>
                <Field label="Description" help={`${description.length} / 200 characters`}>
                    <Textarea
                        ref={descriptionBox}
                        rows={3}
                        className="min-h-20 max-h-[40dvh] resize-none leading-5 [overflow-wrap:anywhere]"
                        value={description}
                        maxLength={200}
                        placeholder={assistant ? "Describe the system, its classes and how they connect…" : "Optional"}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                </Field>
                {!project && (
                    <fieldset className="grid gap-2">
                        <legend className="font-semibold text-sm mb-2">Visibility</legend>
                        <label className="project-visibility">
                            <input
                                type="radio"
                                name="visibility"
                                disabled={full}
                                checked={!listed && !full}
                                onChange={() => setListed(false)}
                            />
                            <FontAwesomeIcon icon={faLock} />
                            <span>
                                <strong>Private</strong>
                                <small>
                                    {full
                                        ? "All five slots are in use."
                                        : "Only you and people you invite can open this project."}
                                </small>
                            </span>
                        </label>
                        <label className="project-visibility">
                            <input type="radio" name="visibility" checked={listed} onChange={() => setListed(true)} />
                            <FontAwesomeIcon icon={faGlobe} />
                            <span>
                                <strong>Public</strong>
                                <small>
                                    Anyone can see your username, diagram, notes and future edits. Members can fork a
                                    copy.
                                </small>
                            </span>
                        </label>
                        {full && (
                            <p className="text-sm text-slate-600">
                                Choose Public or{" "}
                                <a className="underline" href="/account#billing">
                                    upgrade for unlimited private projects
                                </a>
                                .
                            </p>
                        )}
                    </fieldset>
                )}
                <p role="alert" className="text-sm text-destructive empty:hidden">
                    {error || problem}
                </p>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={busy || (full && !listed)}>
                        {project
                            ? "Save"
                            : fork
                              ? listed
                                  ? "Create public fork"
                                  : "Create private fork"
                              : assistant
                                ? listed
                                    ? "Create public project & open AI"
                                    : "Create & open AI"
                                : listed
                                  ? "Create public project"
                                  : "Create project"}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
