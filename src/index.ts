import { bunMonitoring } from "./observability/bun";
import security, { policyHeaders } from "./observability/security";
import { publicMonitoringConfig } from "./observability/config";
import { serve } from "bun";
import { accounts, verifiedSession } from "./accounts/server";
import { protectedPage } from "./accounts/access";
import { accountChat } from "./assistant/vercel";
import { usageRoute } from "./accounts/usage";
import { projects } from "./projects/route";
import { billing } from "./billing/route";
import home from "./index.html";
import signin from "./signin.html";
import signup from "./signup.html";
import gallery from "./gallery.html";
import share from "./share.html";

const withPolicy = (req:Request,response:Response) => {
    for (const [key, value] of Object.entries(policyHeaders(req.url))) response.headers.set(key,value);
    return response;
};
const pageFile = (page:string) => (req:Request)=>withPolicy(req,new Response(Bun.file("dist/"+page+".html")));
const production = process.env.NODE_ENV === "production";
// Protected HTML is built before startup; never register it as a public HTML bundle.
const protectedRoute = (page: "dashboard" | "editor" | "account") => bunMonitoring.wrap(async (req: Request) =>
    withPolicy(req,await protectedPage(req, page, await Bun.file(`dist/${page}.html`).text(), verifiedSession)));
const assets = Object.fromEntries(
    [...new Bun.Glob("*").scanSync({ cwd: "dist", onlyFiles: true })]
        .filter((file) => !file.endsWith(".html") && !file.endsWith(".map"))
        .map((file) => ["/" + file, () => new Response(Bun.file("dist/" + file))])
);

const server = serve({
  hostname: process.env.UML_HOST ?? "0.0.0.0",
  routes: {
    "/": production ? pageFile("index") : home,
    ...assets,
    "/dashboard": protectedRoute("dashboard"),
    "/dashboard.html": protectedRoute("dashboard"),
    "/dashboard/": protectedRoute("dashboard"),
    "/account": protectedRoute("account"),
    "/account.html": protectedRoute("account"),
    "/account/": protectedRoute("account"),
    "/editor": protectedRoute("editor"),
    "/editor.html": protectedRoute("editor"),
    "/editor/": protectedRoute("editor"),
    "/signin": production ? pageFile("signin") : signin,
    "/signup": production ? pageFile("signup") : signup,
    "/gallery": production ? pageFile("gallery") : gallery,
    "/share": production ? pageFile("share") : share,
    "/api/security/csp": security.fetch,
    "/api/observability/config": () => Response.json(publicMonitoringConfig(), { headers: { "Cache-Control": "no-store" } }),
    "/api/auth/*": bunMonitoring.wrap(accounts),
    "/api/chat": { POST: bunMonitoring.wrap(accountChat) },
    "/api/account/usage": bunMonitoring.wrap(usageRoute),
    "/api/projects": bunMonitoring.wrap(projects),
    "/api/billing": bunMonitoring.wrap(billing),
    "/api/billing/webhook": bunMonitoring.wrap(billing),
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
