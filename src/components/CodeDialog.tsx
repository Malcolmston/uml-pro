import { faCheck, faCopy, faDownload } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { fileNameOf, generateCode, languageById, LANGUAGES } from "@/lib/languages";
import type { Diagram, LanguageId, UmlNode } from "@/lib/uml";
import { CodeEditor } from "./CodeEditor";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";

type Props = { nodes: UmlNode[]; diagram: Diagram; language: LanguageId; onClose: () => void };

export function CodeDialog({ nodes, diagram, language: initial, onClose }: Props) {
    const [language, setLanguage] = useState(initial);
    const [id, setId] = useState(nodes[0]!.id);
    const [copied, setCopied] = useState("");
    const [error, setError] = useState("");
    const node = nodes.find((n) => n.id === id)!;
    const code = generateCode(node, diagram, language);
    const fileName = fileNameOf(node, language);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(code);
            setError("");
        } catch {
            setError("The browser didn't allow copying. Download the file, or select the code and copy it.");
        }
    };
    const download = () => {
        const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
        Object.assign(document.createElement("a"), { href: url, download: fileName }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <Dialog title={fileName} size="wide" onClose={onClose}>
            <div className="mb-3 grid grid-cols-2 gap-3">
                <Field label="Language">
                    <NativeSelect value={language} onChange={(e) => setLanguage(e.target.value as LanguageId)}>
                        {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                    </NativeSelect>
                </Field>
                <Field label="Class">
                    <NativeSelect value={id} onChange={(e) => setId(e.target.value)}>
                        {nodes.map((n) => <option key={n.id}>{n.id}</option>)}
                    </NativeSelect>
                </Field>
            </div>
            <CodeEditor value={code} mode={languageById(language).aceMode} label={`${fileName} code`} />
            <p role="alert" className="mt-2 text-sm text-destructive empty:hidden">{error}</p>
            <div className="mt-4 flex justify-end gap-2">
                <Button variant="outline" onClick={copy}>
                    <FontAwesomeIcon icon={copied === code ? faCheck : faCopy} /> {copied === code ? "Copied" : "Copy"}
                </Button>
                <Button variant="outline" onClick={download}><FontAwesomeIcon icon={faDownload} /> Download</Button>
                <Button onClick={onClose}>Close</Button>
            </div>
        </Dialog>
    );
}
