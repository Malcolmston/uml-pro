import { Choice } from "@/components/ui/select";
import {
    faMagnifyingGlass,
    faPlus,
    faSparkles,
    faStar,
    faLayerGroup,
    faImages,
    faCreditCard,
} from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useAccountId } from "@/accounts/RequireSession";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { listProjects, openProject, type Project } from "@/lib/projects";
import { StorageMeter } from "./StorageMeter";
import type { WorkspaceUsage } from "@/projects/limits";
import { workspace, createCloud, getCloud, projectAction } from "@/projects/client";
import { blankSnapshot, type CloudProject } from "@/projects/contracts";
import { ProjectManageDialog } from "./ProjectManageDialog";
import { Header } from "./Header";
import { Page } from "./Page";
import { ProjectCard } from "./ProjectCard";
import { ProjectDialog } from "./ProjectDialog";

const wantsAI = new URLSearchParams(location.search).has("assistant");
const wantsNew = new URLSearchParams(location.search).has("new");
const matches = (project: Project, search: string) =>
    `${project.name} ${project.description}`.toLowerCase().includes(search.trim().toLowerCase());

export function Dashboard() {
    const userId = useAccountId()!;
    const [projects, setProjects] = useState<CloudProject[]>([]);
    const [usage, setUsage] = useState<WorkspaceUsage>();
    const [legacy, setLegacy] = useState(() => listProjects(userId));
    const [loading, setLoading] = useState(true),
        [busy, setBusy] = useState(false);
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState<"recent" | "name">("recent");
    const [view, setView] = useState<"grid" | "list">("grid");
    const [dialog, setDialog] = useState<{ project?: CloudProject; assistant?: boolean } | null>(
        wantsNew ? { assistant: wantsAI } : null,
    );
    const [manage, setManage] = useState<CloudProject | null>(null);
    const [deleted, setDeleted] = useState<CloudProject | null>(null);
    const [error, setError] = useState("");
    const shown = projects
        .filter((p) => matches(p, search))
        .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updated - a.updated));
    const imported = new Set(projects.flatMap((p) => (p.clientId ? [p.clientId] : [])));
    const oldProjects = legacy.filter((p) => !imported.has(p.id));
    const refresh = async () => {
        const data = await workspace();
        setProjects(data.projects);
        setUsage(data.usage);
        setLegacy(listProjects(userId));
    };
    useEffect(() => {
        let active = true;
        const load = () =>
            void workspace()
                .then((data) => {
                    if (active) {
                        setProjects(data.projects);
                        setUsage(data.usage);
                        setLoading(false);
                    }
                })
                .catch(() => {
                    if (active) {
                        setError(
                            "Cloud projects could not be loaded. Your previous browser projects remain on this device.",
                        );
                        setLoading(false);
                    }
                });
        load();
        window.addEventListener("pageshow", load);
        return () => {
            active = false;
            window.removeEventListener("pageshow", load);
        };
    }, [userId]);
    async function run(fn: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            await fn();
            await refresh();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to update cloud projects.");
            await refresh().catch(() => {});
        } finally {
            setBusy(false);
        }
    }
    const closeDialog = () => {
        setError("");
        setDialog(null);
        history.replaceState(null, "", location.pathname);
    };
    const save = (project: Project, listed: boolean, assistant = false) =>
        void run(async () => {
            if (dialog?.project) {
                await projectAction({
                    action: "rename",
                    id: project.id,
                    revision: dialog.project.revision,
                    name: project.name,
                    description: project.description,
                });
                closeDialog();
            } else {
                const created = await createCloud(project.name, project.description, blankSnapshot, project.id, listed);
                closeDialog();
                location.href = "/editor?project=" + created.id + (assistant ? "&assistant=build" : "");
            }
        });
    const copy = (p: CloudProject) =>
        void run(async () => {
            const doc = await getCloud(p.id);
            await createCloud((p.name + " copy").slice(0, 80), p.description, doc.snapshot);
        });
    const remove = (p: CloudProject) => {
        if (
            window.confirm(
                "Remove this cloud project? It will be removed from the gallery and all sharing links will stop working.",
            )
        )
            void run(async () => {
                await projectAction({ action: "delete", id: p.id, revision: p.revision });
                setDeleted(p);
            });
    };
    const restore = () => {
        if (deleted)
            void run(async () => {
                await projectAction({ action: "undelete", id: deleted.id });
                setDeleted(null);
            });
    };
    const importBrowser = () =>
        void run(async () => {
            for (const p of oldProjects) {
                await createCloud(
                    p.name.slice(0, 80) || "Untitled project",
                    p.description.slice(0, 200),
                    openProject(userId, p.id) ?? blankSnapshot,
                    p.id,
                );
            }
        });
    return (
        <Page>
            <Header
                tabs={[
                    ["Workspace", "/dashboard"],
                    ["Gallery", "/gallery"],
                ]}
            />
            <main className="workspace-layout">
                <aside className="workspace-sidebar" aria-label="Workspace navigation">
                    <p>WORKSPACE</p>
                    <a href="/dashboard" aria-current="page" className="workspace-active">
                        <FontAwesomeIcon icon={faLayerGroup} /> My projects{" "}
                        <span className="workspace-count">{projects.length}</span>
                    </a>
                    <a href="/account#billing">
                        <FontAwesomeIcon icon={faCreditCard} /> AI plans &amp; credits
                    </a>
                    <a href="/gallery?starred">
                        <FontAwesomeIcon icon={faStar} /> Starred projects
                    </a>
                    <a href="/gallery">
                        <FontAwesomeIcon icon={faImages} /> Public gallery
                    </a>
                </aside>
                <section className="workspace-main" aria-labelledby="workspace-title">
                    <div className="workspace-heading">
                        <div>
                            <h1 id="workspace-title">My projects</h1>
                            <p>Open a diagram or continue with its AI assistant.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                className="site-button site-button-primary"
                                onClick={() => {
                                    setError("");
                                    setDialog({ assistant: true });
                                }}
                            >
                                <FontAwesomeIcon icon={faSparkles} /> Build with AI
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setError("");
                                    setDialog({});
                                }}
                                className="site-button site-button-outline"
                            >
                                <FontAwesomeIcon icon={faPlus} /> New project
                            </button>
                        </div>
                    </div>
                    {usage && <StorageMeter usage={usage} />}
                    <div className="workspace-filters">
                        <label className="workspace-search">
                            <span className="sr-only">Search projects</span>
                            <FontAwesomeIcon icon={faMagnifyingGlass} />
                            <Input
                                type="search"
                                value={search}
                                placeholder="Search projects…"
                                onChange={(e) => setSearch(e.target.value)}
                                className="border-0 shadow-none bg-transparent focus-visible:ring-0"
                            />
                        </label>
                        <div className="workspace-controls">
                            <label className="workspace-sort">
                                <span className="sr-only">Sort projects</span>
                                <Choice value={sort} onValueChange={(selected) => setSort(selected as typeof sort)}>
                                    <option value="recent">Recently updated</option>
                                    <option value="name">Name A–Z</option>
                                </Choice>
                            </label>
                            <div className="workspace-view" aria-label="Project layout">
                                <button
                                    aria-pressed={view === "grid"}
                                    onClick={() => setView("grid")}
                                    title="Grid view"
                                    aria-label="Grid view"
                                >
                                    ▦
                                </button>
                                <button
                                    aria-pressed={view === "list"}
                                    onClick={() => setView("list")}
                                    title="List view"
                                    aria-label="List view"
                                >
                                    ☰
                                </button>
                            </div>
                        </div>
                    </div>
                    <p role="alert" className="mt-4 text-sm font-semibold text-red-700 empty:hidden">
                        {error}
                    </p>
                    {deleted && (
                        <div role="status" className="workspace-toast">
                            Deleted {deleted.name}.{" "}
                            <button type="button" onClick={restore}>
                                Undo
                            </button>
                        </div>
                    )}
                    {oldProjects.length > 0 && (
                        <div className="workspace-toast">
                            Found {oldProjects.length} previous browser project(s). Import copies without deleting your
                            originals.{" "}
                            <button type="button" disabled={busy} onClick={importBrowser}>
                                Import browser projects
                            </button>
                        </div>
                    )}
                    {loading ? (
                        <p role="status" className="py-10">
                            Loading cloud projects…
                        </p>
                    ) : projects.length === 0 ? (
                        <div className="workspace-empty">
                            <div className="workspace-empty-icon" aria-hidden="true">
                                ◇
                            </div>
                            <h2>Create your first project</h2>
                            <p>Build with the assistant, import code or add your first class by hand.</p>
                            <button
                                className="site-button site-button-primary"
                                onClick={() => {
                                    setError("");
                                    setDialog({});
                                }}
                            >
                                <FontAwesomeIcon icon={faPlus} /> New project
                            </button>
                        </div>
                    ) : shown.length === 0 ? (
                        <div className="workspace-empty">
                            <h2>No matching projects</h2>
                            <p>Try another search term.</p>
                            <button onClick={() => setSearch("")} className="site-button site-button-outline">
                                Clear search
                            </button>
                        </div>
                    ) : (
                        <>
                            <p className="workspace-results">
                                {shown.length} {shown.length === 1 ? "project" : "projects"}
                            </p>
                            <ul className="workspace-projects" data-view={view}>
                                {shown.map((p) => (
                                    <ProjectCard
                                        key={p.id}
                                        project={p}
                                        onEdit={() => {
                                            setError("");
                                            setDialog({ project: p });
                                        }}
                                        onCopy={() => copy(p)}
                                        onDelete={() => remove(p)}
                                        onManage={() => setManage(p)}
                                        busy={busy}
                                    />
                                ))}
                            </ul>
                        </>
                    )}
                </section>
            </main>
            {manage && (
                <ProjectManageDialog
                    project={manage}
                    usage={usage}
                    onClose={() => setManage(null)}
                    onChanged={() => void refresh().catch(() => setError("Unable to refresh workspace."))}
                />
            )}
            {dialog && (
                <ProjectDialog
                    project={dialog.project}
                    assistant={dialog.assistant}
                    busy={busy}
                    problem={error}
                    usage={usage}
                    onSave={save}
                    onClose={closeDialog}
                />
            )}
        </Page>
    );
}
