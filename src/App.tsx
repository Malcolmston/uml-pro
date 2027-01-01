import {projectRole,track} from "./observability/interaction";
import { faSparkles,faCompress,faMagnifyingGlass,faLayerGroup } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { AssistantPanel } from "./components/AssistantPanel";
import { ClassDialog } from "./components/ClassDialog";
import { CodeDialog } from "./components/CodeDialog";
import { GroupDialog, type Group } from "./components/GroupDialog";
import { ImportDialog } from "./components/ImportDialog";
import { InspectDialog } from "./components/InspectDialog";
import { NoteDialog } from "./components/NoteDialog";
import { Toolbar } from "./components/Toolbar";
import { UmlDiagram, type View } from "./components/UmlDiagram";
import { Button } from "./components/ui/button";
import { addLink, nextNoteId, saveNode, saveNote } from "./lib/edit";
import { keyOf } from "./lib/projects";
import { RELATION_TOOLS } from "./lib/tools";
import { languageOf, type Diagram, type Kind, type Relation, type UmlNode, type UmlNote } from "./lib/uml";
import { useAccountId } from "./accounts/RequireSession";
import { useDiagram } from "./lib/useDiagram";
import type {ProjectDocument} from "./projects/contracts";
import {createCloud} from "./projects/client";
import "./index.css";

type Open =
    | { view: View; nodes: UmlNode[]; isNew?: boolean }
    | { view: "group"; group: Group }
    | { view: "note"; note: UmlNote; isNew?: boolean }
    | { view: "import" };

const BLANK: Diagram = { hosts: [], nodes: [], links: [], notes: [] };

const freeName = (diagram: Diagram) => {
    let i = 1;
    while (diagram.nodes.some((n) => n.id === (i === 1 ? "NewClass" : `NewClass${i}`))) i++;
    return i === 1 ? "NewClass" : `NewClass${i}`;
};

export function App({cloud}:{cloud:ProjectDocument}) {
    const userId = useAccountId();
    const name = cloud.name;
    const { diagram, offsets, setOffsets, change, replace, undo, redo, canUndo, canRedo, storageStatus, retry, listed } = useDiagram(keyOf(userId!, cloud.id), BLANK, cloud);
    const [open, setOpen] = useState<Open | null>(null);
    const [link, setLink] = useState<{ type: Relation; from?: string } | null>(null);
    const [isAsking, setIsAsking] = useState(()=>new URLSearchParams(location.search).has("assistant"));
    const [seed,setSeed] = useState<{text:string}|undefined>(() =>
        new URLSearchParams(location.search).get("assistant")==="build" && cloud.description && !cloud.classes
            ? {text:"Build a UML class diagram for this project. "+cloud.description}
            : undefined);
    const [fit,setFit]=useState(false);
    const [working,setWorking]=useState(false);
    useEffect(()=>{
        projectRole(cloud.role);
        const url=new URL(location.href);
        if(url.searchParams.has("assistant")){
            url.searchParams.delete("assistant");
            history.replaceState(null,"",url);
        }
    },[cloud.role]);
    function askAbout(id?:string){
        if(id && diagram.nodes.some(n=>n.id===id&&!n.hiddenFromAI))setSeed({text:"@"+id+" "});
        if(matchMedia("(max-width:767px)").matches)setShowTools(false);
        setLink(null);
        setIsAsking(true);
    }
    function locate(id:string){
        if(matchMedia("(max-width:959px)").matches)setIsAsking(false);
        setFit(false);
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            const box=Array.from(document.querySelectorAll<SVGGElement>(".editor-canvas [data-node]")).find(el=>el.dataset.node===id);
            if(!box)return;
            box.scrollIntoView({block:"center",inline:"center"});
            box.classList.add("editor-highlight");
            setTimeout(()=>box.classList.remove("editor-highlight"),2200);
        }));
    }
    const [showTools, setShowTools] = useState(() => matchMedia("(min-width: 768px)").matches);
    const close = () => setOpen(null);
    const save: typeof change = (...edit) => { change(...edit); close(); };
    // the class picked first can be deleted before the second is picked
    const from = diagram.nodes.find((n) => n.id === link?.from)?.id;

    // a project is on the dashboard from its first change
    useEffect(() => { document.title = `${name} | UML Pro`; }, [name]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setLink(null);
            if(!open && (e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="i"){
                e.preventDefault();
                track("ui.shortcut",{"ui.control":"assistant","ui.enabled":!isAsking});
                if(isAsking)setIsAsking(false);
                else askAbout();
                return;
            }
            // leave undo alone while someone is typing
            if (open || (e.target instanceof HTMLElement && e.target.closest("input,textarea,[contenteditable]")) || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
            e.preventDefault();
            (e.shiftKey ? redo : undo)();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const add = (kind: Kind) => setOpen({ view: "edit", isNew: true, nodes: [{ id: freeName(diagram), kind, level: 0 }] });
    const pick = (id: string) => {
        if (!link) return;
        if (!from) return setLink({ type: link.type, from: id });
        if (from === id) return setLink({ type: link.type });
        change((d) => addLink(d, { from, to: id, type: link.type }));
        setLink(null);
    };
    const isEmpty = !diagram.nodes.length && !diagram.notes?.length;
    const tool = RELATION_TOOLS.find((t) => t.type === link?.type);

    return (
        <div className="editor-shell">
            <header className="editor-topbar">
                <div className="editor-identity"><a href="/dashboard" aria-label="Back to workspace" className="editor-logo">U<span>.</span></a><span className="editor-divider" aria-hidden="true">/</span><div className="editor-title"><h1>{name}</h1><p>{listed&&"Public · "}{storageStatus === "full" ? "Storage full — changes not synced" : storageStatus === "conflict" ? "A collaborator saved a newer version" : storageStatus === "error" ? "Changes could not be synced" : storageStatus === "saved" ? "Saved to cloud" : "Saving…"}</p></div></div>
                <div className="editor-actions">{cloud&&(storageStatus==="error"||storageStatus==="conflict"||storageStatus==="full")&&<><Button size="sm" variant="outline" onClick={retry}>Retry</Button><Button size="sm" variant="outline" onClick={()=>void createCloud((cloud.name+" recovered").slice(0,80),cloud.description,{diagram,offsets}).then(p=>{try{localStorage.removeItem(keyOf(userId!,cloud.id)+":draft");}catch{}location.href="/editor?project="+p.id;}).catch(()=>alert("Could not save a copy. Your local draft remains on this device."))}>Save as copy</Button></>}
                    <Button variant="outline" size="sm" aria-expanded={showTools} aria-controls="editor-tools" onClick={() => setShowTools(v => !v)}>{showTools ? "Hide tools" : "Tools"}</Button>
                    <Button size="sm" className="assistant-launch" aria-label="Assistant" data-working={working} title="Toggle assistant (Ctrl or ⌘ + I)" onClick={() => isAsking?setIsAsking(false):askAbout()} aria-expanded={isAsking}><FontAwesomeIcon icon={faSparkles} /><span>{working?"Working…":"Assistant"}</span></Button>
                </div>
            </header>
            <div className="editor-body">
            {showTools && <Toolbar project={name} connecting={link?.type} canUndo={canUndo} canRedo={canRedo} hasClasses={diagram.nodes.length > 0} isEmpty={isEmpty}
                onAdd={add}
                onConnect={(type) => setLink((l) => (l?.type === type ? null : { type }))}
                onGroup={(kind) => setOpen({ view: "group", group: { kind } })}
                onNote={(kind) => setOpen({ view: "note", isNew: true, note: { id: nextNoteId(diagram), kind, text: "" } })}
                onImport={() => setOpen({ view: "import" })}
                onCode={() => setOpen({ view: "code", nodes: diagram.nodes })}
                onUndo={undo} onRedo={redo}
                onNew={() => { if (window.confirm("Clear this diagram? You can undo this action.")) change(() => BLANK); }} /> }

            <main className="editor-main">
                <div className="editor-canvas min-h-0 flex-1 overflow-auto p-4 diagram-grid">
                    <UmlDiagram fit={fit} onAsk={askAbout} diagram={diagram} offsets={offsets} setOffsets={setOffsets} change={change}
                        onView={(view, nodes) => setOpen({ view, nodes })}
                        onEditGroup={(group) => setOpen({ view: "group", group })}
                        onEditNote={(note) => setOpen({ view: "note", note })}
                        onPick={link ? pick : undefined} picked={from} />
                </div>

                {isEmpty && !isAsking && !open && (
                    <div className="editor-empty">
                        <div aria-hidden="true" className="editor-empty-symbol"><FontAwesomeIcon icon={faLayerGroup}/></div>
                        <h2>Start your diagram</h2><p>Describe a system and review an AI draft, or start with your own classes and code.</p>
                        <Button className="w-full mb-2" onClick={()=>askAbout()}><FontAwesomeIcon icon={faSparkles}/> Build with AI</Button>
                        <div><Button variant="outline" onClick={() => add("class")}>Add class</Button><Button variant="outline" onClick={() => setOpen({ view: "import" })}>Import code</Button></div>
                    </div>
                )}
                {tool && (
                    <div role="status" className="flex items-center justify-center gap-3 border-t bg-background px-3 py-1.5 text-sm">
                        {from ? tool.steps[1] : tool.steps[0]}
                        <Button size="sm" variant="outline" onClick={() => setLink(null)}>Cancel</Button>
                    </div>
                )}
                <footer className="editor-status"><span>{diagram.nodes.length} {diagram.nodes.length === 1 ? "class" : "classes"} · {diagram.links.length} {diagram.links.length === 1 ? "connection" : "connections"}</span>{!isEmpty && <button className="editor-fit" data-action={fit?"actual size":"fit diagram"} aria-pressed={fit} onClick={()=>setFit(v=>!v)}>
                 <FontAwesomeIcon icon={fit?faMagnifyingGlass:faCompress}/> {fit?"Actual size":"Fit diagram"}</button>}
                 {listed?<a className="text-violet-700 hover:underline" href={"/gallery?id="+cloud.id}>Public gallery ↗</a>:<span>Cloud project</span>}</footer>
            </main>
            <AssistantPanel projectId={cloud.id} seed={seed} onSeedUsed={()=>setSeed(undefined)} onLocate={locate} onWorking={setWorking} onUndo={undo} onApply={next=>{
                    const applied=replace(next);
                    setFit(true);
                    if(matchMedia("(max-width:959px)").matches)setIsAsking(false);
                    return applied;
                }} saved={{ diagram, offsets }} isOpen={isAsking && !open} onClose={() => setIsAsking(false)} />
            </div>

            {open?.view === "edit" && (
                <ClassDialog node={open.nodes[0]!} isNew={!!open.isNew} diagram={diagram} onClose={close}
                    onSave={(node) => save((d) => saveNode(d, node, open.isNew ? undefined : open.nodes[0]!.id), { from: open.nodes[0]!.id, to: node.id })} />
            )}
            {open?.view === "code" && (
                <CodeDialog nodes={open.nodes} diagram={diagram} language={languageOf(open.nodes[0]!, diagram.hosts)} onClose={close} />
            )}
            {open?.view === "inspect" && <InspectDialog node={open.nodes[0]!} diagram={diagram} onClose={close} />}
            {open?.view === "group" && <GroupDialog group={open.group} diagram={diagram} onSave={save} onClose={close} />}
            {open?.view === "note" && (
                <NoteDialog note={open.note} isNew={!!open.isNew} diagram={diagram} onSave={(note) => save((d) => saveNote(d, note))} onClose={close} />
            )}
            {open?.view === "import" && <ImportDialog diagram={diagram} onImport={(d) => save(() => d)} onClose={close} />}
        </div>
    );
}

export default App;
