import { faCopy, faPen, faTrash } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useAccountId } from "@/accounts/RequireSession";
import { useMemo } from "react";
import { DiagramPicture } from "@/components/DiagramPicture";
import { openProject, type Project } from "@/lib/projects";

type Props = { project: Project; onEdit: () => void; onCopy: () => void; onDelete: () => void };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function ProjectCard({ project, onEdit, onCopy, onDelete }: Props) {
    const userId = useAccountId()!;
    const saved = useMemo(() => openProject(userId, project.id), [userId, project]);
    const { nodes = [], notes = [] } = saved?.diagram ?? {};
    const errors = notes.filter((n) => n.kind === "error").length;
    const actions = [
        { label: "Edit details", icon: faPen, onClick: onEdit },
        { label: "Make a copy", icon: faCopy, onClick: onCopy },
        { label: "Delete", icon: faTrash, onClick: onDelete },
    ];

    return (
        <li data-project={project.name}
            className="workspace-card">
            <a href={`/editor?project=${encodeURIComponent(project.id)}`} className="workspace-card-link">
                <span className="diagram-grid workspace-card-preview">
                    {nodes.length || notes.length
                        ? <DiagramPicture diagram={saved!.diagram} offsets={saved!.offsets} className="max-h-full max-w-full" />
                        : <span className="text-sm text-slate-600">Nothing drawn yet</span>}
                </span>
                <span className="workspace-card-title">
                    <span className="block truncate text-lg font-semibold">{project.name}</span>
                    {project.description && <span className="mt-1 line-clamp-2 text-sm text-slate-600">{project.description}</span>}
                </span>
            </a>
            <div className="workspace-card-meta">
                <p>
                    {plural(nodes.length, "class", "classes")}
                    {errors > 0 && <span className="font-semibold text-red-700">, {plural(errors, "error", "errors")}</span>}
                    <br />
                    Changed {new Date(project.updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <div className="flex gap-1 text-sm">
                    {actions.map((a) => (
                        <button key={a.label} type="button" title={a.label} aria-label={`${a.label}: ${project.name}`} onClick={a.onClick}
                            className="workspace-icon-button">
                            <FontAwesomeIcon icon={a.icon} />
                        </button>
                    ))}
                </div>
            </div>
        </li>
    );
}
