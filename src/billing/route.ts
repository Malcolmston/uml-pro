import {bindAction} from "../observability/account";
import { verifiedSession } from "../accounts/server";
import { modelsFor } from "./models";
import { isPlan } from "./plans";
import { statusFor } from "./store";
import { ChangeError } from "./changes";
import { checkout, switchPlan, checkoutEnabled, checkoutMode, portal, portalEnabled, webhook } from "./stripe";
const reply = (value: unknown, status = 200) =>
    Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
export async function billing(req: Request) {
    if (new URL(req.url).pathname === "/api/billing/webhook")
        return req.method === "POST" ? webhook(req) : reply({ error: "Method not allowed" }, 405);
    try {
        const session = await verifiedSession(req.headers);
        if (!session) return reply({ error: "Sign in required" }, 401);
        const id = session.user.id;
        if (req.method === "GET") {
            const {
                plan,
                allowance,
                spent,
                reserved,
                renews,
                paymentReviewRequired,
                paymentAttention,
                scheduled,
                changing,
                carried,
            } = await statusFor(id);
            return reply({
                plan,
                allowance,
                scheduled,
                changing,
                carried,
                remaining: Math.max(0, allowance - spent - reserved),
                reserved,
                renews,
                paymentReviewRequired,
                paymentAttention,
                checkout: checkoutEnabled && !paymentReviewRequired,
                checkoutMode,
                portal: portalEnabled,
                models: await modelsFor(plan),
            });
        }
        if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
        if (req.headers.get("origin") !== process.env.APP_ORIGIN?.trim())
            return reply({ error: "Invalid origin" }, 403);
        const raw = await req.text();
        if (raw.length > 1000) return reply({ error: "Invalid request" }, 400);
        const { action, plan, review } = JSON.parse(raw);
        if(typeof action==="string")bindAction(req.headers,action);
        if (action === "change" && isPlan(plan) && plan !== 0) {
            await switchPlan(id, plan, review);
            return reply({ processing: true });
        }
        if (action === "portal") return reply({ url: await portal(id) });
        if (action === "checkout" && isPlan(plan) && plan !== 0) return reply(await checkout(id, plan));
        return reply({ error: "Invalid plan" }, 400);
    } catch (e) {
        if (e instanceof ChangeError) return reply({ error: e.message }, 409);
        console.error("billing request failed", e instanceof Error ? e.name : "unknown");
        return reply({ error: "Billing unavailable or subscription already active." }, 503);
    }
}
export default { fetch: billing };
