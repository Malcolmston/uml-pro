import { useState, type FormEvent } from "react";
import { NOTE_STYLE } from "@/lib/notes";
import type { Diagram, UmlNote } from "@/lib/uml";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { Preview } from "./Preview";
import { Button } from "./ui/button";
import { Choice } from "./ui/select";
import { Textarea } from "./ui/textarea";

type Props = { note: UmlNote; isNew: boolean; diagram: Diagram; onSave: (note: UmlNote) => void; onClose: () => void };

export function NoteDialog({ note, isNew, diagram, onSave, onClose }: Props) {
    const [text, setText] = useState(note.text);
    const [on, setOn] = useState(note.on ?? "");
    const [error, setError] = useState("");
    const word = NOTE_STYLE[note.kind].label.toLowerCase();
    const draft: UmlNote = { ...note, text: text.trim(), on: on || undefined };

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!draft.text) return setError(`Write something in the ${word}.`);
        onSave(draft);
    };

    return (
        <Dialog title={`${isNew ? "New" : "Edit"} ${word}`} onClose={onClose}>
            <form onSubmit={save} className="grid gap-4">
                <Field label="Text">
                    <Textarea value={text} rows={3} autoFocus onChange={(e) => { setText(e.target.value); setError(""); }}
                        placeholder={note.kind === "error" ? "What is wrong?" : "What should people know?"} />
                </Field>
                <Field label="Attach to">
                    <Choice value={on} onValueChange={selected=> setOn(selected)}>
                        <option value="">Nothing</option>
                        {diagram.nodes.map((n) => <option key={n.id}>{n.id}</option>)}
                    </Choice>
                </Field>
                <Preview within={diagram} show={on ? [on] : []} notes={[draft]} />
                <p role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit">{isNew ? "Add" : "Save"}</Button>
                </div>
            </form>
        </Dialog>
    );
}
