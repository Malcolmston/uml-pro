import { useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { DiagramPicture } from "@/components/DiagramPicture";
import { demo } from "@/lib/demo";
import { fileNameOf, generateCode, languageById, LANGUAGES } from "@/lib/languages";
import type { LanguageId } from "@/lib/uml";

const order = demo.nodes.find((n) => n.id === "Order")!;

// one class of the demo, written by the real generators in the chosen language
export function CodeSample() {
    const [language, setLanguage] = useState<LanguageId>("typescript");

    return (
        <>
            <div role="group" aria-label="Language" className="mt-8 flex flex-wrap gap-2">
                {LANGUAGES.map((l) => (
                    <button key={l.id} type="button" aria-pressed={l.id === language} onClick={() => setLanguage(l.id)}
                        className="flex items-center gap-2 rounded-full border border-slate-300 px-3 py-1 text-sm font-semibold outline-none transition hover:border-slate-900 focus-visible:ring-2 focus-visible:ring-amber-600 aria-pressed:border-slate-900 aria-pressed:bg-slate-900 aria-pressed:text-white">
                        <span className="size-2.5 rounded-full" style={{ background: languageById(l.id).color }} />
                        {l.label}
                    </button>
                ))}
            </div>
            <div className="mt-5 grid gap-5 lg:grid-cols-[2fr_3fr]">
                <div className="diagram-grid flex items-center justify-center rounded-2xl border border-slate-200 p-5">
                    <DiagramPicture diagram={{ hosts: [], nodes: [order], links: [] }} within={demo} className="h-auto max-w-full" />
                </div>
                <div className="min-w-0 overflow-hidden rounded-2xl bg-slate-900 text-slate-100">
                    <p className="border-b border-slate-700 px-5 py-3 font-mono text-xs text-slate-300">{fileNameOf(order, language)}</p>
                    <CodeEditor value={generateCode(order, demo, language)} mode={languageById(language).aceMode} label={`${fileNameOf(order, language)} generated code`} className="h-80 !rounded-none !border-0" />
                </div>
            </div>
        </>
    );
}
