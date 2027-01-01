import * as Sentry from "@sentry/react";
import { accountTag, controlName, identityInput, type Activity } from "./activity";
import { safeRoute } from "./privacy";

let actor: string | undefined;
let role: string | undefined;
let plan: number | undefined;
let generation = 0;
let active = false;
export function track(event: Activity, fields: Record<string, string | number | boolean> = {}) {
    if (!active) return;
    try {
        Sentry.logger.info(event, {
            "app.event": event,
            "app.route": safeRoute(location.pathname),
            ...(actor ? { "user.id": actor } : {}),
            ...(role ? { "project.role": role } : {}),
            ...(plan !== undefined ? { "account.plan": plan } : {}),
            ...fields,
        });
    } catch {
        /* Analytics must not interrupt the editor. */
    }
}
export function projectRole(value: string) {
    role = value;
}
export function accountPlan(value: number) {
    plan = value;
}
export function currentActor() {
    return accountTag(actor);
}
export function identify(id?: string) {
    if (!active) return;
    if (actor) {
        role = undefined;
        plan = undefined;
    }
    const token = ++generation;
    actor = undefined;
    if (!id) {
        role = undefined;
        plan = undefined;
        return;
    }
    void crypto.subtle
        ?.digest("SHA-256", new TextEncoder().encode(identityInput(id)))
        .then((bytes) => {
            if (token !== generation) return;
            actor = "uml_" + Array.from(new Uint8Array(bytes, 0, 16), (n) => n.toString(16).padStart(2, "0")).join("");
            track("account.ready");
        })
        .catch(() => {});
}
function area(el: Element) {
    if (el.closest("dialog,[role=dialog]")) return "dialog";
    if (el.closest("[role=menu],[role=listbox]")) return "menu";
    if (el.closest(".editor-assistant")) return "assistant";
    if (el.closest(".editor-canvas")) return "canvas";
    if (el.closest("header")) return "header";
    if (el.closest("nav,.workspace-sidebar")) return "navigation";
    if (el.closest(".workspace-main")) return "workspace";
    if (el.closest(".gallery-wrap")) return "gallery";
    return "page";
}
const selector =
    "button,a[href],summary,[role=button],[role=menuitem],[role=option],[role=tab],[role=switch],input[type=submit],input[type=button],input[type=checkbox],input[type=radio],[role=menuitemcheckbox],[role=menuitemradio],[role=radio]";
export function observeInteractions() {
    if (active) return;
    active = true;
    track("page.view");
    document.addEventListener(
        "click",
        (e) => {
            const el = e.target instanceof Element ? e.target.closest(selector) : null;
            if (!el || el.matches(":disabled,[aria-disabled=true],[data-track-open]")) return;
            const kind =
                el.getAttribute("role") ??
                (el.matches("a") ? "link" : el.matches("input") ? el.getAttribute("type")! : el.localName);
            const label =
                el.getAttribute("data-action") ??
                el.getAttribute("aria-label") ??
                el.getAttribute("title") ??
                el.textContent ??
                "";
            const state = el.getAttribute("aria-checked") ?? el.getAttribute("aria-pressed");
            track("ui.press", {
                "ui.area": area(el),
                "ui.control": controlName(label, kind),
                "ui.index": el.parentElement ? Array.from(el.parentElement.children).indexOf(el) : 0,
                ...(state !== null ? { "ui.enabled": state !== "true" } : {}),
            });
        },
        true,
    );
    for (const [type, event] of [
        ["change", "ui.change"],
        ["submit", "ui.submit"],
        ["contextmenu", "ui.menu"],
        ["dblclick", "ui.double_click"],
        ["close", "ui.dialog_close"],
    ] as const) {
        document.addEventListener(
            type,
            (e) => {
                const el = e.target;
                if (!(el instanceof Element)) return;
                if (type === "change" && el.matches("input[type=password],input[autocomplete=one-time-code]")) return;
                track(event, { "ui.area": area(el), "ui.control": el.matches("form") ? "form" : "field" });
            },
            true,
        );
    }
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) void Sentry.flush(1000).catch(() => {});
    });
}
