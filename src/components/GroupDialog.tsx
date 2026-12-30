import { useState, type FormEvent } from "react";
import { nextHostLevel, saveHost, savePackage, saveTag } from "@/lib/edit";
import { languageById, LANGUAGES } from "@/lib/languages";
import type { Diagram, LanguageId } from "@/lib/uml";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { Preview } from "./Preview";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { NativeSelect } from "./ui/native-select";
import { Switch } from "./ui/switch";

export type Group = { kind: "host"; id?: string } | { kind: "package"; name?: string; host?: string } | { kind: "tag"; name?: string };
type Props = { group: Group; diagram: Diagram; onSave: (edit: (diagram: Diagram) => Diagram) => void; onClose: () => void };

const PLACEHOLDER = { host: "KotlinRuntime", package: "com.example.app", tag: "needs review" };

// makes or changes a host, a package or a tag by picking its classes
export function GroupDialog({ group, diagram, onSave, onClose }: Props) {
    const isHost = group.kind === "host";
    const oldName = isHost ? group.id : group.name;
    const oldHost = diagram.hosts.find((h) => isHost && h.id === group.id);
    const [name, setName] = useState(oldName ?? "");
    // only the languages in use are listed, until someone asks for more
    const used = LANGUAGES.filter((l) => diagram.hosts.some((h) => h.language === l.id));
    const [language, setLanguage] = useState<LanguageId>(oldHost?.language ?? used[0]?.id ?? "java");
    const [showAll, setShowAll] = useState(!used.length);
    const listed = showAll ? LANGUAGES : used.includes(languageById(language)) ? used : [...used, languageById(language)];
    const [ids, setIds] = useState(() => (oldName
        ? diagram.nodes.filter((n) => group.kind === "host" ? n.host === oldName
            : group.kind === "tag" ? n.tags?.includes(oldName)
            : n.package === oldName && n.host === group.host).map((n) => n.id)
        : []));
    const [error, setError] = useState("");
    const word = group.kind;
    const id = name.trim();
    const edit = (d: Diagram) => {
        if (group.kind === "host") return saveHost(d, { id, language, level: oldHost?.level ?? nextHostLevel(d) }, ids, oldName);
        if (group.kind === "tag") return saveTag(d, id, ids, oldName);
        return savePackage(d, id, ids, oldName ? { name: oldName, host: group.host } : undefined);
    };

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!id) return setError(`Give the ${word} a name.`);
        if (word === "package" && id !== oldName && !/^\w+(\.\w+)*$/.test(id)) return setError("A package looks like com.example.app.");
        if (isHost && id !== oldName && diagram.hosts.some((h) => h.id === id)) return setError(`There is already a host called ${id}.`);
        if (word === "tag" && id.includes(",")) return setError("A tag can't have a comma in it.");
        if (!ids.length) return setError(`Turn on at least one class for the ${word}.`);
        onSave(edit);
    };

    return (
        <Dialog title={oldName ? `Edit ${oldName}` : `New ${word}`} onClose={onClose}>
            <form onSubmit={save} className="grid gap-4">
                <Field label="Name"><Input value={name} autoFocus placeholder={PLACEHOLDER[word]} onChange={(e) => setName(e.target.value)} /></Field>
                {isHost && (
                    <Field label="Language">
                        <NativeSelect value={language} onChange={(e) => (e.target.value === "more" ? setShowAll(true) : setLanguage(e.target.value as LanguageId))}>
                            {listed.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                            {!showAll && <option value="more">More languages</option>}
                        </NativeSelect>
                    </Field>
                )}
                <fieldset>
                    <legend className="mb-1.5 text-sm font-medium">{word === "tag" ? "Classes with this tag" : "Classes inside"}</legend>
                    <div className="max-h-40 overflow-auto rounded-md border p-1">
                        {diagram.nodes.length === 0 && <p className="p-2 text-sm text-muted-foreground">Add a class first.</p>}
                        {diagram.nodes.map((n) => (
                            <Switch key={n.id} label={n.id} checked={ids.includes(n.id)}
                                onChange={(on) => setIds((list) => (on ? [...list, n.id] : list.filter((x) => x !== n.id)))} />
                        ))}
                    </div>
                </fieldset>
                <Preview within={edit(diagram)} show={id ? ids : []} empty="Give it a name and turn on a class." />
                <p role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit">Save</Button>
                </div>
            </form>
        </Dialog>
    );
}
