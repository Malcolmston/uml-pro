import { load, type Saved } from "./saved";

const prefix = (userId: string) => {
    if (!userId) throw new Error("A signed-in account is required");
    return "uml-pro:account:" + encodeURIComponent(userId);
};
export const projectListKey = (userId: string) => prefix(userId) + ":projects";
export const DEFAULT_ID = "first"; // the project /editor opens when no other is named

export type Project = { id: string; name: string; description: string; updated: number };

export const keyOf = (userId: string, id: string) => prefix(userId) + ":project:" + encodeURIComponent(id);

// newest first
export function listProjects(userId: string): Project[] {
    try {
        const list = JSON.parse(localStorage.getItem(projectListKey(userId)) ?? "[]");
        return (Array.isArray(list) ? list : [])
            .filter((p) => typeof p?.id === "string" && typeof p.name === "string")
            .map((p) => ({ id: p.id, name: p.name, description: typeof p.description === "string" ? p.description : "", updated: Number(p.updated) || 0 }))
            .sort((a, b) => b.updated - a.updated);
    } catch {
        return []; // nothing saved, or storage is turned off
    }
}

const write = (userId: string, list: Project[]) => localStorage.setItem(projectListKey(userId), JSON.stringify(list));

export function saveProject(userId: string, project: Project, saved?: Saved | null) {
    if (saved) localStorage.setItem(keyOf(userId, project.id), JSON.stringify(saved));
    write(userId, [project, ...listProjects(userId).filter((p) => p.id !== project.id)]);
}

export function removeProject(userId: string, id: string) {
    write(userId, listProjects(userId).filter((p) => p.id !== id));
    localStorage.removeItem(keyOf(userId, id));
}

export const newProject = (name: string, description: string): Project =>
    ({ id: Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join(""), name, description, updated: Date.now() });

export const projectName = (userId: string, id: string) =>
    listProjects(userId).find((p) => p.id === id)?.name ?? (id === DEFAULT_ID ? "My first project" : "Untitled project");

// notes that a project was just changed
export function touchProject(userId: string, id: string) {
    try {
        const old = listProjects(userId).find((p) => p.id === id);
        saveProject(userId, { id, name: projectName(userId, id), description: "", ...old, updated: Date.now() });
    } catch { /* storage is full or turned off; the diagram still works */ }
}

export const openProject = (userId: string, id: string) => load(keyOf(userId, id));
