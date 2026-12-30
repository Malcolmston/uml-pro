import { serve } from "bun";
import { chat } from "./assistant/chat";
import dashboard from "./dashboard.html";
import editor from "./editor.html";
import home from "./index.html";

const server = serve({
  routes: {
    "/": home,
    "/dashboard": dashboard,
    "/editor": editor,
    "/api/chat": { POST: (req) => chat(req) },
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
