import { Preview } from "./Preview";
import { faCopy, faPen, faTrash, faShareNodes, faSparkles } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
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
            <a
                data-action="open project"
                href={"/editor?project=" + encodeURIComponent(p.id)}
                className="workspace-card-link"
            >
                <div className="workspace-card-preview">
                    <Preview
                        item={{
                            classes: p.classes,
                            preview: p.thumbnail?.preview ?? [],
                            edges: p.thumbnail?.edges ?? [],
                        }}
                    />
                    {p.classes > 0 && (
                        <span className="workspace-class-count">
                            {p.classes} {p.classes === 1 ? "class" : "classes"}
                        </span>
                    )}
                </div>
                <span className="workspace-card-title">
                    <span className="block truncate text-lg font-semibold">{p.name}</span>
                    {p.description && <span className="mt-1 line-clamp-2 text-sm text-slate-600">{p.description}</span>}
                </span>
            </a>
            {p.role !== "viewer" && (
                <a
                    className="workspace-assistant"
                    data-action="assistant"
                    href={"/editor?project=" + p.id + "&assistant=1"}
                >
                    <FontAwesomeIcon icon={faSparkles} /> Open assistant
                </a>
            )}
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
                    Changed{" "}
                    <time
                        className="whitespace-nowrap"
                        dateTime={new Date(p.updated).toISOString()}
                        title={new Date(p.updated).toLocaleString()}
                    >
                        {new Date(p.updated).toLocaleDateString(undefined, { dateStyle: "medium" })}
                    </time>
                </p>
                <div className="flex flex-wrap gap-1">
                    <button
                        data-action="copy"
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
                                data-action="edit details"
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
                                data-action="sharing and history"
                                title="Sharing and history"
                                aria-label={"Manage " + p.name}
                                onClick={onManage}
                            >
                                <FontAwesomeIcon icon={faShareNodes} />
                            </button>
                            <button
                                data-action="delete"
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
