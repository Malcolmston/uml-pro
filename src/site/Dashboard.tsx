import { faMagnifyingGlass, faPlus } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useAccountId } from "@/accounts/RequireSession";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { listProjects, newProject, openProject, removeProject, saveProject, type Project } from "@/lib/projects";
import type { Saved } from "@/lib/saved";
import { BillingPanel } from "./BillingPanel";
import { Header } from "./Header";
import { LinkButton } from "./LinkButton";
import { Page } from "./Page";
import { ProjectCard } from "./ProjectCard";
import { ProjectDialog } from "./ProjectDialog";

const wantsNew = new URLSearchParams(location.search).has("new");
const matches = (project: Project, search: string) => `${project.name} ${project.description}`.toLowerCase().includes(search.trim().toLowerCase());

export function Dashboard() {
    const userId = useAccountId()!;
    const [projects, setProjects] = useState(() => listProjects(userId));
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState<"recent" | "name">("recent");
    const [view, setView] = useState<"grid" | "list">("grid");
    const [dialog, setDialog] = useState<{ project?: Project } | null>(wantsNew ? {} : null);
    const [deleted, setDeleted] = useState<{ project: Project; saved: Saved | null } | null>(null);
    const [error, setError] = useState("");
    const shown = projects.filter((p) => matches(p, search)).sort((a,b) => sort === "name" ? a.name.localeCompare(b.name) : b.updated - a.updated);

    // projects can change in another tab, or in the editor before coming back
    useEffect(() => {
        const refresh = () => setProjects(listProjects(userId));
        window.addEventListener("storage", refresh);
        window.addEventListener("pageshow", refresh);
        return () => {
            window.removeEventListener("storage", refresh);
            window.removeEventListener("pageshow", refresh);
        };
    }, [userId]);

    const store = (action: () => void) => {
        try {
            action();
            setError("");
            return true;
        } catch {
            setError("This browser couldn't save that. Its storage may be full or turned off.");
            return false;
        } finally {
            setProjects(listProjects(userId));
        }
    };
    const closeDialog = () => {
        setDialog(null);
        history.replaceState(null, "", location.pathname); // or a reload would open it again
    };
    const save = (project: Project) => {
        const isNew = !dialog?.project;
        if (store(() => saveProject(userId, project))) {
            closeDialog();
            if (isNew) location.href = `/editor?project=${encodeURIComponent(project.id)}`;
        }
    };
    const copy = (p: Project) => store(() => saveProject(userId, newProject(`${p.name} copy`, p.description), openProject(userId, p.id)));
    const remove = (project: Project) => {
        if (!window.confirm(`Delete "${project.name}" from your workspace?`)) return;
        const saved = openProject(userId, project.id);
        if (store(() => removeProject(userId, project.id))) setDeleted({ project, saved });
    };
    const restore = () => {
        if (deleted && store(() => saveProject(userId, deleted.project, deleted.saved))) setDeleted(null);
    };

    return (
        <Page>
            <Header tabs={[["Workspace", "/dashboard"], ["Demo", "/editor?demo"]]} />
            <main className="workspace-layout">
                <aside className="workspace-sidebar" aria-label="Workspace navigation">
                    <p>WORKSPACE</p>
                    <a href="/dashboard" aria-current="page" className="workspace-active"><span aria-hidden="true">▦</span> My projects <span className="workspace-count">{projects.length}</span></a>
                    <a href="#billing"><span aria-hidden="true">◉</span> AI plans &amp; credits</a>
                    <a href="/editor?demo"><span aria-hidden="true">◇</span> Example diagram</a>
                    <button className="site-button site-button-outline mt-4 w-full" onClick={() => setDialog({})}><FontAwesomeIcon icon={faPlus} /> New project</button>
                    <div className="workspace-storage"><strong>On this device</strong><p>Your diagrams are saved in this browser for your account. They do not sync between devices yet.</p></div>
                </aside>
                <section className="workspace-main" aria-labelledby="workspace-title">
                    <div className="workspace-heading">
                        <div><h1 id="workspace-title">My projects</h1><p>Manage your diagrams and software models.</p></div>
                        <button type="button" onClick={() => setDialog({})} className="site-button site-button-primary"><FontAwesomeIcon icon={faPlus} /> New project</button>
                    </div>
                    <div className="workspace-filters">
                        <label className="workspace-search">
                            <span className="sr-only">Search projects</span><FontAwesomeIcon icon={faMagnifyingGlass} />
                            <Input type="search" value={search} placeholder="Search projects…" onChange={(e) => setSearch(e.target.value)} className="border-0 shadow-none bg-transparent focus-visible:ring-0" />
                        </label>
                        <div className="workspace-controls">
                            <label className="workspace-sort"><span className="sr-only">Sort projects</span><select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="recent">Recently updated</option><option value="name">Name A–Z</option></select></label>
                            <div className="workspace-view" aria-label="Project layout"><button aria-pressed={view === "grid"} onClick={() => setView("grid")} title="Grid view" aria-label="Grid view">▦</button><button aria-pressed={view === "list"} onClick={() => setView("list")} title="List view" aria-label="List view">☰</button></div>
                        </div>
                    </div>
                    <p role="alert" className="mt-4 text-sm font-semibold text-red-700 empty:hidden">{error}</p>
                    {deleted && <div role="status" className="workspace-toast">Deleted {deleted.project.name}. <button type="button" onClick={restore}>Undo</button></div>}
                    {projects.length === 0 ? (
                        <div className="workspace-empty"><div className="workspace-empty-icon" aria-hidden="true">◇</div><h2>Create your first project</h2><p>Start with a blank diagram, then add classes, connect relationships or import existing source code.</p><button className="site-button site-button-primary" onClick={() => setDialog({})}><FontAwesomeIcon icon={faPlus} /> New project</button><LinkButton href="/editor?demo" outline>Explore sample</LinkButton></div>
                    ) : shown.length === 0 ? <div className="workspace-empty"><h2>No matching projects</h2><p>Try another search term.</p><button onClick={() => setSearch("")} className="site-button site-button-outline">Clear search</button></div> : (
                        <><p className="workspace-results">{shown.length} {shown.length === 1 ? "project" : "projects"}</p><ul className="workspace-projects" data-view={view}>{shown.map(p => <ProjectCard key={p.id} project={p} onEdit={() => setDialog({ project: p })} onCopy={() => copy(p)} onDelete={() => remove(p)} />)}</ul></>
                    )}
                <BillingPanel />
                </section>
            </main>
            {dialog && <ProjectDialog project={dialog.project} onSave={save} onClose={closeDialog} />}
        </Page>
    );
}
