import { serve } from "bun";
import { accounts } from "./accounts/server";
import { chat } from "./assistant/chat";
import dashboard from "./dashboard.html";
import editor from "./editor.html";
import home from "./index.html";
import signin from "./signin.html";
import signup from "./signup.html";

const server = serve({
  routes: {
    "/": home,
    "/dashboard": dashboard,
    "/editor": editor,
    "/signin": signin,
    "/signup": signup,
    "/api/auth/*": accounts,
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
