import { cp, rm } from "node:fs/promises";

// puts the pages from dist/ and the functions where Vercel looks for them:
// https://vercel.com/docs/build-output-api
const out = ".vercel/output";
await rm(out, { recursive: true, force: true });
await cp("dist", `${out}/static`, { recursive: true, filter: (file) => !file.endsWith(".map") });

const pages = ["dashboard", "editor", "signin", "signup"];
await Bun.write(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [{ handle: "filesystem" }, { src: "^/api/auth/.*$", dest: "/api/auth" }],
  overrides: Object.fromEntries(pages.map((page) => [`${page}.html`, { path: page }])),
}));

const functions = { chat: "src/assistant/vercel.ts", auth: "src/accounts/vercel.ts" };
for (const [name, entry] of Object.entries(functions)) {
  const fn = `${out}/functions/api/${name}.func`;
  // pg only looks for pg-native when it is asked to
  await Bun.build({ entrypoints: [entry], outdir: fn, naming: "index.mjs", target: "node", format: "esm", external: ["pg-native"] });
  await Bun.write(`${fn}/.vc-config.json`, JSON.stringify({
    runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", supportsResponseStreaming: true, maxDuration: 120,
  }));
}
