import { faMagnifyingGlass, faPlus } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useAccountId } from "@/accounts/RequireSession";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { listProjects, newProject, openProject, removeProject, saveProject, type Project } from "@/lib/projects";
import type { Saved } from "@/lib/saved";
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
    const [dialog, setDialog] = useState<{ project?: Project } | null>(wantsNew ? {} : null);
    const [deleted, setDeleted] = useState<{ project: Project; saved: Saved | null } | null>(null);
    const [error, setError] = useState("");
    const shown = projects.filter((p) => matches(p, search));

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
        closeDialog();
        if (store(() => saveProject(userId, project)) && isNew) location.href = `/editor?project=${project.id}`;
    };
    const copy = (p: Project) => store(() => saveProject(userId, newProject(`${p.name} copy`, p.description), openProject(userId, p.id)));
    const remove = (project: Project) => {
        const saved = openProject(userId, project.id);
        if (store(() => removeProject(userId, project.id))) setDeleted({ project, saved });
    };
    const restore = () => {
        if (deleted && store(() => saveProject(userId, deleted.project, deleted.saved))) setDeleted(null);
    };

    return (
        <Page>
            <Header tabs={[["Home", "/"], ["Dashboard", "/dashboard"], ["Demo", "/editor?demo"]]} />

            <main className="mx-auto w-full max-w-6xl px-6 pb-12">
                <div className="flex flex-wrap items-end justify-between gap-6">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-700">Dashboard</p>
                        <h1 className="mt-3 text-4xl font-semibold text-balance">Every blueprint in one place.</h1>
                        <p className="mt-3 text-slate-700">Projects are saved on this device, separately for your account.</p>
                    </div>
                    <button type="button" onClick={() => setDialog({})}
                        className="rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white outline-none transition hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2">
                        <FontAwesomeIcon icon={faPlus} /> New project
                    </button>
                </div>

                {projects.length > 0 && (
                    <label className="relative mt-8 block max-w-sm">
                        <span className="sr-only">Search projects</span>
                        <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500" />
                        <Input type="search" value={search} placeholder="Search projects" onChange={(e) => setSearch(e.target.value)} className="h-10 rounded-full bg-white pl-10" />
                    </label>
                )}

                <p role="alert" className="mt-6 text-sm font-semibold text-red-700 empty:hidden">{error}</p>
                {deleted && (
                    <p role="status" className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm">
                        Deleted {deleted.project.name}.
                        <button type="button" onClick={restore} className="font-semibold underline underline-offset-4">Undo</button>
                    </p>
                )}

                {projects.length === 0 && (
                    <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
                        <h2 className="text-2xl font-semibold">No projects yet</h2>
                        <p className="mb-6 mt-3 text-slate-600">Create one to start modeling your first system, or look around the demo.</p>
                        <LinkButton href="/editor?demo" outline>View demo</LinkButton>
                    </div>
                )}
                {projects.length > 0 && shown.length === 0 && <p className="mt-8 text-slate-700">No project matches your search.</p>}
                <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {shown.map((p) => (
                        <ProjectCard key={p.id} project={p} onEdit={() => setDialog({ project: p })} onCopy={() => copy(p)} onDelete={() => remove(p)} />
                    ))}
                </ul>
            </main>

            {dialog && <ProjectDialog project={dialog.project} onSave={save} onClose={closeDialog} />}
        </Page>
    );
}
