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
import "ace-builds/src-noconflict/theme-one_dark";
import type { Ace } from "ace-builds";
import { useEffect, useRef } from "react";

// The same Ace component handles editable imports and read-only generated source.
type Props = {
    value: string;
    mode: string;
    label: string;
    onChange?: (value: string) => void;
    className?: string;
    height?: number;
};

export function CodeEditor({ value, mode, label, onChange, className, height }: Props) {
    const host = useRef<HTMLDivElement>(null);
    const editor = useRef<Ace.Editor | null>(null);
    const latest = useRef({ value, mode, label, onChange });
    latest.current = { value, mode, label, onChange };
    const readOnly = !onChange;
    const settingValue = useRef(false);

    useEffect(() => {
        const element = host.current!;
        const initial = latest.current;
        const made = ace.edit(element, {
            theme: readOnly ? "ace/theme/one_dark" : "ace/theme/github",
            mode: `ace/mode/${initial.mode}`,
            fontSize: 13,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            tabSize: 4, useWorker: false, showPrintMargin: false,
            showLineNumbers: true, showGutter: true, showFoldWidgets: true,
            readOnly, highlightActiveLine: !readOnly, highlightGutterLine: !readOnly,
        });
        made.setValue(initial.value, -1);
        made.session.setMode(`ace/mode/${initial.mode}`);
        const input = made.textInput.getElement();
        input.setAttribute("aria-label", initial.label);
        input.setAttribute("aria-readonly", String(readOnly));
        made.renderer.setPadding(12);
        made.renderer.setScrollMargin(8, 8, 0, 0);
        const changed = () => { if (!settingValue.current) latest.current.onChange?.(made.getValue()); };
        made.on("change", changed);
        editor.current = made;
        const observer = new ResizeObserver(() => made.resize());
        observer.observe(element);
        return () => {
            observer.disconnect();
            made.off("change", changed);
            editor.current = null;
            made.destroy();
        };
    }, [readOnly]);

    useEffect(() => {
        const made = editor.current;
        if (made && made.getValue() !== value) {
            settingValue.current = true;
            try { made.setValue(value, -1); }
            finally { settingValue.current = false; }
        }
    }, [value]);
    useEffect(() => editor.current?.session.setMode(`ace/mode/${mode}`), [mode]);
    useEffect(() => editor.current?.textInput.getElement().setAttribute("aria-label", label), [label]);

    return <div ref={host} style={height === undefined ? undefined : { height }}
        className={`syntax-editor min-w-0 w-full overflow-hidden rounded-lg border ${className ?? (height === undefined ? "h-[min(55vh,460px)]" : "")}`}
        data-code-mode={mode} data-read-only={readOnly} />;
}
