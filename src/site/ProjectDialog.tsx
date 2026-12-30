import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/Dialog";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newProject, type Project } from "@/lib/projects";

type Props = { project?: Project; onSave: (project: Project) => void; onClose: () => void };

export function ProjectDialog({ project, onSave, onClose }: Props) {
    const [name, setName] = useState(project?.name ?? "Untitled project");
    const [description, setDescription] = useState(project?.description ?? "");
    const [error, setError] = useState("");

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return setError("Give the project a name.");
        const text = { name: name.trim(), description: description.trim() };
        onSave(project ? { ...project, ...text } : newProject(text.name, text.description));
    };

    return (
        <Dialog title={project ? "Edit project" : "New project"} onClose={onClose}>
            <form onSubmit={save} className="grid gap-4">
                <Field label="Name"><Input value={name} maxLength={80} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} /></Field>
                <Field label="Description"><Input value={description} maxLength={200} placeholder="Optional" onChange={(e) => setDescription(e.target.value)} /></Field>
                <p role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit">{project ? "Save" : "Create project"}</Button>
                </div>
            </form>
        </Dialog>
    );
}
