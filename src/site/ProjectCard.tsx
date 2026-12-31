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
            className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.08)] transition focus-within:border-slate-900 hover:border-slate-900/40">
            <a href={`/editor?project=${encodeURIComponent(project.id)}`} className="flex flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600">
                <span className="diagram-grid flex h-44 items-center justify-center border-b border-slate-200 p-4">
                    {nodes.length || notes.length
                        ? <DiagramPicture diagram={saved!.diagram} offsets={saved!.offsets} className="max-h-full max-w-full" />
                        : <span className="text-sm text-slate-600">Nothing drawn yet</span>}
                </span>
                <span className="block px-5 pt-4">
                    <span className="block truncate text-lg font-semibold">{project.name}</span>
                    {project.description && <span className="mt-1 line-clamp-2 text-sm text-slate-600">{project.description}</span>}
                </span>
            </a>
            <div className="flex items-end justify-between gap-3 px-5 pb-4 pt-3 text-xs text-slate-600">
                <p>
                    {plural(nodes.length, "class", "classes")}
                    {errors > 0 && <span className="font-semibold text-red-700">, {plural(errors, "error", "errors")}</span>}
                    <br />
                    Changed {new Date(project.updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <div className="flex gap-1 text-sm">
                    {actions.map((a) => (
                        <button key={a.label} type="button" title={a.label} aria-label={`${a.label}: ${project.name}`} onClick={a.onClick}
                            className="grid size-8 place-items-center rounded-full outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-amber-600">
                            <FontAwesomeIcon icon={a.icon} />
                        </button>
                    ))}
                </div>
            </div>
        </li>
    );
}
