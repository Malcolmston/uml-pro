import { faBoxOpen, faFileImport, faFloppyDisk, faNoteSticky, faPenRuler } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DiagramPicture } from "@/components/DiagramPicture";
import { demo } from "@/lib/demo";
import { CODE_ICON, KIND_TOOLS, RELATION_TOOLS } from "@/lib/tools";
import { Card } from "./Card";
import { CodeSample } from "./CodeSample";
import { Header } from "./Header";
import { LinkButton } from "./LinkButton";
import { Page } from "./Page";

const FEATURES = [
    { icon: faPenRuler, color: "#2563EB", title: "Draw it", text: "Add classes from the toolbar, connect them with two clicks and drag them where you want." },
    { icon: faFileImport, color: "#0891B2", title: "Import code", text: "Open files you already have, or paste code. Classes, members and relationships are read for you." },
    { icon: CODE_ICON, color: "#7C3AED", title: "Generate code", text: "Turn any class into a source file in 12 languages, then copy or download it." },
    { icon: faBoxOpen, color: "#0F766E", title: "Hosts and packages", text: "Show which program and which package each class lives in, even across languages." },
    { icon: faNoteSticky, color: "#A16207", title: "Notes, tags and errors", text: "Leave a note, label classes by topic and flag what still has to be fixed." },
    { icon: faFloppyDisk, color: "#DB2777", title: "Saved as you go", text: "Every project stays in your browser between visits, and each change can be undone." },
];

const STEPS = [
    ["Start with an idea or a file", "Name a project, then add your first class or import the code you already have."],
    ["Shape the system", "Connect classes, group them, and leave notes where something needs a second look."],
    ["Take the code with you", "Generate a class in the language you work in and carry on in your own editor."],
] as const;

const TOOLS = [...KIND_TOOLS, ...RELATION_TOOLS];

export function Home() {
    return (
        <Page>
            <Header tabs={[["Features", "#features"], ["How it works", "#how"], ["Code", "#code"], ["Pricing", "#pricing"], ["Dashboard", "/dashboard"]]} />

            <main>
                <section id="home" className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-12 pt-6 lg:grid-cols-2">
                    <div className="space-y-6">
                        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-700">Design systems, faster</p>
                        <h1 className="text-4xl font-semibold leading-tight text-balance md:text-5xl">Model complex systems with clarity, not chaos.</h1>
                        <p className="text-lg text-slate-700">
                            Draw class diagrams, or make them from the code you already have. Then turn them back into code in 12 languages.
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <LinkButton href="/dashboard?new">Start a project</LinkButton>
                            <LinkButton href="/editor?demo" outline>View demo</LinkButton>
                        </div>
                    </div>
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.1)]">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Made in the editor</p>
                        <div role="img" aria-label="A class diagram of a small shop, with an order, its items and an error note"
                            className="diagram-grid mt-4 rounded-2xl border border-slate-200 p-3">
                            <DiagramPicture diagram={demo} className="mx-auto h-auto max-w-full" />
                        </div>
                    </div>
                </section>

                <Card id="features" label="Features" title="A studio for system thinkers."
                    text="Everything you need to plan a program, explain one, or make sense of one somebody else wrote.">
                    <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {FEATURES.map((f) => (
                            <li key={f.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                                <span className="grid size-10 place-items-center rounded-xl text-lg text-white" style={{ background: f.color }}>
                                    <FontAwesomeIcon icon={f.icon} />
                                </span>
                                <h3 className="mt-4 font-semibold">{f.title}</h3>
                                <p className="mt-2 text-sm text-slate-600">{f.text}</p>
                            </li>
                        ))}
                    </ul>
                    <h3 className="mt-10 font-semibold">Every shape you need</h3>
                    <ul className="mt-4 flex flex-wrap gap-2">
                        {TOOLS.map((t) => (
                            <li key={t.label} className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-sm">
                                <span className="grid size-6 place-items-center rounded-full text-xs text-white" style={{ background: t.color }}>
                                    <FontAwesomeIcon icon={t.icon} />
                                </span>
                                {t.label}
                            </li>
                        ))}
                    </ul>
                </Card>

                <Card id="how" label="How it works" title="From idea to code in three steps."
                    text="Start from nothing or from a program that already exists.">
                    <ol className="mt-8 grid gap-8 md:grid-cols-3">
                        {STEPS.map(([title, text], i) => (
                            <li key={title} className="border-t-2 border-amber-600 pt-4">
                                <p className="text-2xl font-semibold text-amber-700">{i + 1}</p>
                                <h3 className="mt-2 font-semibold">{title}</h3>
                                <p className="mt-2 text-sm text-slate-600">{text}</p>
                            </li>
                        ))}
                    </ol>
                </Card>

                <Card id="code" label="Code" title="One class, 12 languages."
                    text="Pick a language to see the same class written in it. This is the code the editor gives you.">
                    <CodeSample />
                </Card>

                <Card id="pricing" label="Pricing" title="Plans are coming soon."
                    text="We are finalizing plans that fit solo builders through enterprise teams. You can explore the demo for free, or sign in to create projects." />

                <section className="mx-auto w-full max-w-6xl px-6 py-8">
                    <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-slate-900 p-6 text-white sm:p-10">
                        <h2 className="text-3xl font-semibold text-balance">Ready to draw your system?</h2>
                        <a href="/dashboard?new" className="rounded-full bg-amber-400 px-5 py-2 text-sm font-semibold text-slate-900 outline-none transition hover:bg-amber-300 focus-visible:ring-2 focus-visible:ring-white">
                            Create your first project
                        </a>
                    </div>
                </section>
            </main>
        </Page>
    );
}
