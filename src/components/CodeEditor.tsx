import ace from "ace-builds/src-noconflict/ace";
import "ace-builds/src-noconflict/mode-c_cpp";
import "ace-builds/src-noconflict/mode-csharp";
import "ace-builds/src-noconflict/mode-golang";
import "ace-builds/src-noconflict/mode-java";
import "ace-builds/src-noconflict/mode-javascript";
import "ace-builds/src-noconflict/mode-kotlin";
import "ace-builds/src-noconflict/mode-php";
import "ace-builds/src-noconflict/mode-python";
import "ace-builds/src-noconflict/mode-ruby";
import "ace-builds/src-noconflict/mode-rust";
import "ace-builds/src-noconflict/mode-swift";
import "ace-builds/src-noconflict/mode-typescript";
import "ace-builds/src-noconflict/theme-github";
import type { Ace } from "ace-builds";
import { useEffect, useRef } from "react";

// "onChange" makes it editable
type Props = { value: string; mode: string; label: string; onChange?: (value: string) => void };

export function CodeEditor({ value, mode, label, onChange }: Props) {
    const host = useRef<HTMLDivElement>(null);
    const editor = useRef<Ace.Editor | null>(null);
    const latest = useRef(onChange);
    latest.current = onChange;
    const readOnly = !onChange;

    useEffect(() => {
        const made = ace.edit(host.current!, {
            theme: "ace/theme/github", fontSize: 13, tabSize: 4, useWorker: false, showPrintMargin: false,
            readOnly, highlightActiveLine: !readOnly, highlightGutterLine: !readOnly,
        });
        made.on("change", () => latest.current?.(made.getValue()));
        editor.current = made;
        return () => made.destroy();
    }, [readOnly]);

    useEffect(() => {
        if (editor.current && editor.current.getValue() !== value) editor.current.setValue(value, -1);
    }, [value]);
    useEffect(() => editor.current?.session.setMode(`ace/mode/${mode}`), [mode]);
    useEffect(() => editor.current?.textInput.getElement().setAttribute("aria-label", label), [label]);

    return <div ref={host} className="h-[min(55vh,460px)] w-full rounded border" />;
}
