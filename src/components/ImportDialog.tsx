import { faFolderOpen } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import { fetchGithubFile } from "@/lib/github-import";
import { Input } from "./ui/input";
import { importCode, type Source } from "@/lib/importers";
import { languageById, languageOfFile, LANGUAGES } from "@/lib/languages";
import type { Diagram, LanguageId } from "@/lib/uml";
import { CodeEditor } from "./CodeEditor";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";

type Props = { diagram: Diagram; onImport: (diagram: Diagram) => void; onClose: () => void };

export function ImportDialog({ diagram, onImport, onClose }: Props) {
    const [github,setGithub]=useState("");
    const [language, setLanguage] = useState<LanguageId>("java");
    const [code, setCode] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const picker = useRef<HTMLInputElement>(null);

    const isOpen = useRef(false);
    useEffect(() => {
        isOpen.current = true;
        return () => { isOpen.current = false; };
    }, []);

    const run = async (sources: Source[] | Promise<Source[]>) => {
        setBusy(true);
        setMessage("");
        try {
            const result = await importCode(await sources, diagram);
            if (!isOpen.current) return; // cancelled while it was reading
            if (result.names.length) return onImport(result.diagram);
            setMessage("No classes found. Check that the language matches the code.");
        } catch (error) {
            console.error(error);
            setMessage("That code couldn't be read. Check your connection and try again.");
        }
        setBusy(false);
    };

    const openFiles = async (files: File[]) => {
        const known = files.flatMap((file) => {
            const match = languageOfFile(file.name);
            return match ? { file, language: match.id } : [];
        });
        if (!known.length) return setMessage("Those file types aren't supported.");
        await run(Promise.all(known.map(async ({ file, language }) => ({ language, code: await file.text() }))));
    };

    return (
        <Dialog title="Import code" size="wide" onClose={onClose}>
            <div className="mb-3 flex items-end gap-3">
                <div className="flex-1">
                    <Field label="Language of the pasted code">
                        <NativeSelect value={language} onChange={(e) => setLanguage(e.target.value as LanguageId)}>
                            {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                        </NativeSelect>
                    </Field>
                </div>
                <Button variant="outline" disabled={busy} onClick={() => picker.current!.click()}>
                    <FontAwesomeIcon icon={faFolderOpen} /> Choose files
                </Button>
                <input ref={picker} type="file" multiple hidden accept={LANGUAGES.flatMap((l) => l.extensions.map((e) => `.${e}`)).join()}
                    onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void openFiles(files); }} />
            </div>
            <div className="mb-4 flex items-end gap-2"><div className="flex-1"><Field label="Public GitHub source file"><Input placeholder="https://github.com/owner/repo/blob/main/file.ts" value={github} onChange={e=>setGithub(e.target.value)}/></Field></div><Button variant="outline" disabled={busy||!github.trim()} onClick={()=>void run(fetchGithubFile(github).then(s=>[s]))}>Import GitHub file</Button></div>
            <CodeEditor value={code} mode={languageById(language).aceMode} label="Code to import" onChange={setCode} />
            <p role="status" className="mt-2 min-h-5 text-sm text-destructive">{message}</p>
            <p className="text-xs text-muted-foreground">A class with the same name as one in the diagram replaces it. You can undo this.</p>
            <div className="mt-4 flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>Cancel</Button>
                <Button disabled={busy || !code.trim()} onClick={() => run([{ language, code }])}>{busy ? "Importing" : "Import"}</Button>
            </div>
        </Dialog>
    );
}
