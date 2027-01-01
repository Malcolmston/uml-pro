import type { Log } from "@sentry/core";
import { safeEnvironment, safeRelease, safeRoute } from "./privacy";

// Only fixed application vocabulary may appear in a log. A user-supplied label
// (e.g. a diagram class, search result or suggested AI answer) never becomes one.
const controls = new Set([
    "button",
    "link",
    "submit",
    "switch",
    "menuitem",
    "option",
    "combobox",
    "sort gallery",
    "sort projects",
    "clear search",
    "uml pro home",
    "tab",
    "summary",
    "radio",
    "select",
    "form",
    "field",
    "class",
    "abstract class",
    "interface",
    "enum",
    "record",
    "annotation",
    "extends",
    "implements",
    "composition",
    "aggregation",
    "association",
    "dependency",
    "host",
    "package",
    "note",
    "error",
    "tag",
    "import",
    "generate",
    "undo",
    "redo",
    "clear canvas",
    "fit diagram",
    "actual size",
    "fit to panel",
    "show to ai",
    "hide from ai",
    "ask assistant",
    "assistant",
    "expand assistant",
    "shrink assistant",
    "close assistant",
    "new chat",
    "chat history",
    "open chat",
    "delete chat",
    "choose model",
    "select model",
    "example",
    "quick action",
    "clarification",
    "locate class",
    "include notes and source previews",
    "send",
    "stop",
    "apply changes",
    "apply valid changes",
    "dismiss",
    "regenerate proposal",
    "try again",
    "retry",
    "back to assistant",
    "jump to latest",
    "start a new chat",
    "use description",
    "build with ai",
    "new project",
    "edit details",
    "copy",
    "delete",
    "sharing and history",
    "create project",
    "create & open ai",
    "create public project & open ai",
    "create public project",
    "create public fork",
    "create private fork",
    "star",
    "unstar",
    "fork",
    "copy link",
    "open project",
    "starred",
    "all projects",
    "show tools",
    "hide tools",
    "tools",
    "add class",
    "import code",
    "view as code",
    "save",
    "cancel",
    "close",
    "edit",
    "inspect",
    "reset position",
    "swap direction",
    "generate code",
    "publish to gallery",
    "make private",
    "invite",
    "revoke",
    "restore",
    "sign in",
    "sign out",
    "sign up",
    "create account",
    "workspace",
    "gallery",
    "account",
    "pricing",
    "profile",
    "projects & privacy",
    "ai plans & usage",
    "sign-in & security",
    "billing",
    "upgrade",
    "manage subscription",
    "back to workspace",
    "public gallery",
    "ai plans & credits",
    "starred projects",
    "my projects",
    "features",
    "code generation",
    "home",
    "zoom in",
    "zoom out",
    "fit",
    "next",
    "previous",
    "grid view",
    "list view",
    "choose plan",
    "passkey",
    "google",
    "apple",
    "new class",
    "sign in with apple",
    "sign in with google",
]);
export function controlName(label: string, kind: string) {
    const normalized = label.trim().toLowerCase();
    return controls.has(normalized) ? normalized : controls.has(kind) ? kind : "button";
}
const events = [
    "page.view",
    "account.ready",
    "ui.press",
    "ui.change",
    "ui.shortcut",
    "ui.submit",
    "ui.menu",
    "ui.double_click",
    "ui.drag",
    "ui.select",
    "ui.dialog_close",
    "diagram.change",
    "diagram.undo",
    "diagram.redo",
    "diagram.move",
    "diagram.replace",
    "assistant.request",
    "assistant.continue",
    "assistant.stop",
    "assistant.answer",
    "assistant.proposal",
    "assistant.question",
    "assistant.error",
    "assistant.apply",
    "assistant.dismiss",
    "api.response",
] as const;
export type Activity = (typeof events)[number];
export const accountTag = (id: unknown) => (typeof id === "string" && /^uml_[a-f0-9]{32}$/.test(id) ? id : undefined);
export const identityInput = (id: string) => "umlpro.app:account:" + id;

const authActions = new Set([
    "sign-in/email",
    "sign-in/username",
    "sign-in/social",
    "sign-up/email",
    "sign-out",
    "passkey/verify-authentication",
    "passkey/verify-registration",
    "passkey/delete-passkey",
    "passkey/update-passkey",
    "update-user",
    "change-password",
    "request-password-reset",
    "reset-password",
]);
export function authAction(url: string) {
    const path = new URL(url).pathname;
    if (!path.startsWith("/api/auth/")) return;
    const action = path.slice("/api/auth/".length);
    return authActions.has(action) ? action : undefined;
}

export function cleanLog(log: Log): Log | null {
    const a = log.attributes ?? {};
    if (!events.includes(log.message as Activity) || a["app.event"] !== log.message) return null;
    const clean: Record<string, unknown> = {
        "app.event": String(log.message),
        "app.route": safeRoute(String(a["app.route"])),
        "app.signed_in": !!accountTag(a["user.id"]),
        "sentry.environment": safeEnvironment(String(a["sentry.environment"])),
    };
    if (accountTag(a["user.id"])) clean["user.id"] = a["user.id"];
    const release = safeRelease(String(a["sentry.release"] ?? ""));
    if (release) clean["sentry.release"] = release;
    if (
        authActions.has(String(a["api.action"])) ||
        [
            "create",
            "star",
            "fork",
            "save",
            "rename",
            "delete",
            "undelete",
            "restore",
            "invite",
            "revoke",
            "visibility",
            "publish",
            "unpublish",
            "publicRead",
            "deleteChat",
            "checkout",
            "portal",
            "change",
            "request",
            "continue",
        ].includes(String(a["api.action"]))
    )
        clean["api.action"] = String(a["api.action"]);
    if (controls.has(String(a["ui.control"]))) clean["ui.control"] = String(a["ui.control"]);
    if (
        ["assistant", "canvas", "dialog", "header", "navigation", "workspace", "gallery", "page", "menu"].includes(
            String(a["ui.area"]),
        )
    )
        clean["ui.area"] = String(a["ui.area"]);
    if (["owner", "viewer", "editor"].includes(String(a["project.role"])))
        clean["project.role"] = String(a["project.role"]);
    if (["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(String(a["http.request.method"])))
        clean["http.request.method"] = String(a["http.request.method"]);
    for (const k of ["http.response.status_code", "duration.ms", "changes.count", "account.plan", "ui.index"]) {
        const n = a[k];
        if (typeof n === "number" && Number.isSafeInteger(n) && n >= 0) clean[k] = n;
    }
    if (typeof a["ui.enabled"] === "boolean") clean["ui.enabled"] = a["ui.enabled"];
    return { level: "info", message: log.message, attributes: clean };
}
