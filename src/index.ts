import { serve } from "bun";
import { accounts, verifiedSession } from "./accounts/server";
import { protectedPage } from "./accounts/access";
import { accountChat } from "./assistant/vercel";
import { billing } from "./billing/route";
import home from "./index.html";
import signin from "./signin.html";
import signup from "./signup.html";

// Protected HTML is built before startup; never register it as a public HTML bundle.
const protectedRoute = (page: "dashboard" | "editor") => async (req: Request) =>
    protectedPage(req, page, await Bun.file(`dist/${page}.html`).text(), verifiedSession);
const assets = Object.fromEntries(
    [...new Bun.Glob("*").scanSync({ cwd: "dist", onlyFiles: true })]
        .filter((file) => !file.endsWith(".html") && !file.endsWith(".map"))
        .map((file) => ["/" + file, () => new Response(Bun.file("dist/" + file))])
);

const server = serve({
  hostname: process.env.UML_HOST ?? "0.0.0.0",
  routes: {
    "/": home,
    ...assets,
    "/dashboard": protectedRoute("dashboard"),
    "/dashboard.html": protectedRoute("dashboard"),
    "/dashboard/": protectedRoute("dashboard"),
    "/editor": protectedRoute("editor"),
    "/editor.html": protectedRoute("editor"),
    "/editor/": protectedRoute("editor"),
    "/signin": signin,
    "/signup": signup,
    "/api/auth/*": accounts,
    "/api/chat": { POST: accountChat },
    "/api/billing": billing,
    "/api/billing/webhook": billing,
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
