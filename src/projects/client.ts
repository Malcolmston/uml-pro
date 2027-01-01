import {
    blankSnapshot,
    type CloudProject,
    type ProjectDocument,
    type ProjectCommand,
    type Version,
    type Collaborator,
} from "./contracts";
import type { WorkspaceUsage } from "./limits";
import type { GalleryResult, GalleryDocument } from "./contracts";
import type { ChatSummary, SavedTurn } from "../assistant/history";
import type { Saved } from "../lib/saved";
export class ProjectError extends Error {
    constructor(
        message: string,
        public readonly status: number,
    ) {
        super(message);
    }
}
async function json<T>(res: Response): Promise<T> {
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new ProjectError(typeof data.error === "string" ? data.error : "Project request failed.", res.status);
    return data as T;
}
type Page = { projects: CloudProject[]; usage: WorkspaceUsage; hasMore: boolean };
export async function workspace() {
    const load = (offset: number) => fetch("/api/projects?offset=" + offset, { cache: "no-store" }).then(json<Page>);
    const first = await load(0);
    let page = first,
        offset = 0;
    const all = new Map(first.projects.map((p) => [p.id, p]));
    while (page.hasMore) {
        page = await load((offset += 200));
        for (const p of page.projects) all.set(p.id, p);
    }
    return { projects: [...all.values()], usage: first.usage };
}
export const listCloud = () => workspace().then((r) => r.projects);
export const storageUsage = () => fetch("/api/projects?usage", { cache: "no-store" }).then(json<WorkspaceUsage>);
export const galleryItems = (q: string, page: number, sort: string, signal: AbortSignal, starred = false) =>
    fetch(
        "/api/projects?gallery&" +
            new URLSearchParams({ q, page: String(page), sort, ...(starred && { starred: "1" }) }),
        {
            cache: "no-store",
            signal,
        },
    ).then(json<GalleryResult>);
export const galleryDocument = (id: string) =>
    fetch("/api/projects?gallery&id=" + encodeURIComponent(id), { cache: "no-store" }).then(json<GalleryDocument>);
export const chatList = (id: string, offset = 0) =>
    fetch("/api/projects?" + new URLSearchParams({ chats: "1", id, offset: String(offset) }), {
        cache: "no-store",
    }).then(json<{ items: ChatSummary[]; hasMore: boolean }>);
export async function chatTurns(id: string, thread: string) {
    const turns: SavedTurn[] = [];
    for (;;) {
        const page = await fetch(
            "/api/projects?" + new URLSearchParams({ chats: "1", id, thread, offset: String(turns.length) }),
            { cache: "no-store" },
        ).then(json<{ items: SavedTurn[]; hasMore: boolean }>);
        turns.push(...page.items);
        if (!page.hasMore) return turns.reverse();
    }
}
export const getCloud = (id: string) =>
    fetch("/api/projects?id=" + encodeURIComponent(id), { cache: "no-store" }).then(json<ProjectDocument>);
export const getHistory = (id: string) =>
    fetch("/api/projects?history&id=" + encodeURIComponent(id), { cache: "no-store" })
        .then(json<{ versions: Version[] }>)
        .then((r) => r.versions);
export const getMembers = (id: string) =>
    fetch("/api/projects?members&id=" + encodeURIComponent(id), { cache: "no-store" }).then(
        json<{ members: Collaborator[]; published: boolean; listed: boolean; revision: number }>,
    );
export function projectAction<T = ProjectDocument>(command: ProjectCommand): Promise<T> {
    return fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
    }).then(json<T>);
}
export const createCloud = (
    name: string,
    description: string,
    snapshot: Saved = blankSnapshot,
    clientId: string = crypto.randomUUID(),
    listed = false,
) => projectAction({ action: "create", name, description, snapshot, clientId, listed });
