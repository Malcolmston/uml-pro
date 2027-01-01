import { faCopy, faPen, faTrash } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { formatBytes } from "@/projects/limits";
import type { CloudProject } from "@/projects/contracts";
type Props = {
    project: CloudProject;
    onEdit: () => void;
    onCopy: () => void;
    onDelete: () => void;
    onManage: () => void;
    busy: boolean;
};
export function ProjectCard({ project: p, onEdit, onCopy, onDelete, onManage, busy }: Props) {
    return (
        <li className="workspace-card">
            <a href={"/editor?project=" + encodeURIComponent(p.id)} className="workspace-card-link">
                <span className="diagram-grid workspace-card-preview">
                    <div className="rounded-xl bg-white/90 border px-4 py-3 text-center">
                        <strong className="text-3xl">{p.classes}</strong>
                        <p className="text-sm text-slate-600">{p.classes === 1 ? "class" : "classes"}</p>
                    </div>
                </span>
                <span className="workspace-card-title">
                    <span className="block truncate text-lg font-semibold">{p.name}</span>
                    {p.description && <span className="mt-1 line-clamp-2 text-sm text-slate-600">{p.description}</span>}
                </span>
            </a>
            <div className="workspace-card-meta">
                <p>
                    {p.role === "owner" ? "Owner" : p.role === "editor" ? "Shared · editor" : "Shared · viewer"}
                    {p.listed ? " · Public" : p.role === "owner" ? (p.published ? " · Unlisted" : " · Private") : ""}
                    {p.bytes !== undefined && " · " + formatBytes(p.bytes)}
                    {p.errors > 0 && <span className="text-red-700"> · {p.errors} errors</span>}
                    {p.source && (
                        <a
                            className="block truncate text-violet-700 hover:underline"
                            href={"/gallery?id=" + p.source.id}
                        >
                            Forked from {p.source.author && `@${p.source.author}/`}
                            {p.source.name}
                        </a>
                    )}
                    {!p.source && <br />}
                    Changed {new Date(p.updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <div className="flex flex-wrap gap-1">
                    <button
                        title="Copy"
                        aria-label={"Copy " + p.name}
                        className="workspace-icon-button"
                        disabled={busy}
                        onClick={onCopy}
                    >
                        <FontAwesomeIcon icon={faCopy} />
                    </button>
                    {p.role === "owner" && (
                        <>
                            <button
                                title="Edit details"
                                aria-label={"Edit " + p.name}
                                disabled={busy}
                                className="workspace-icon-button"
                                onClick={onEdit}
                            >
                                <FontAwesomeIcon icon={faPen} />
                            </button>
                            <button
                                disabled={busy}
                                className="workspace-icon-button"
                                title="Sharing and history"
                                aria-label={"Manage " + p.name}
                                onClick={onManage}
                            >
                                ↗
                            </button>
                            <button
                                title="Delete"
                                aria-label={"Delete " + p.name}
                                disabled={busy}
                                className="workspace-icon-button"
                                onClick={onDelete}
                            >
                                <FontAwesomeIcon icon={faTrash} />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </li>
    );
}
