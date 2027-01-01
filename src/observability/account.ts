import { createHash } from "node:crypto";
import { identityInput } from "./activity";
// Per-request association only. Never put authenticated user data on a global scope.
const actors = new WeakMap<Headers, string>();
export function bindActor(headers: Headers, id: string) {
    actors.set(headers, "uml_" + createHash("sha256").update(identityInput(id)).digest("hex").slice(0, 32));
}
export const requestActor = (headers: Headers) => actors.get(headers);
const actions = new WeakMap<Headers, string>();
export function bindAction(headers: Headers, action: string) {
    actions.set(headers, action);
}
export const requestAction = (headers: Headers) => actions.get(headers);
