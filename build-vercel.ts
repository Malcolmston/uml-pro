import { cp, rm } from "node:fs/promises";

// puts the pages from dist/ and the assistant's function where Vercel looks for them:
// https://vercel.com/docs/build-output-api
const out = ".vercel/output";
await rm(out, { recursive: true, force: true });
await cp("dist", `${out}/static`, { recursive: true, filter: (file) => !file.endsWith(".map") });

const pages = ["dashboard", "editor"];
await Bun.write(`${out}/config.json`, JSON.stringify({
  version: 3,
  overrides: Object.fromEntries(pages.map((page) => [`${page}.html`, { path: page }])),
}));

const fn = `${out}/functions/api/chat.func`;
await Bun.build({ entrypoints: ["src/assistant/vercel.ts"], outdir: fn, naming: "index.mjs", target: "node", format: "esm" });
await Bun.write(`${fn}/.vc-config.json`, JSON.stringify({
  runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", supportsResponseStreaming: true, maxDuration: 120,
}));
