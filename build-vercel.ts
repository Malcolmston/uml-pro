import { cp, rm } from "node:fs/promises";
import path from "node:path";
import { policyHeaders } from "./src/observability/security";
import { sentryArtifacts } from "./sentry-artifacts";

const out = ".vercel/output";
await rm(out, { recursive: true, force: true });
const protectedPages = ["dashboard", "editor", "account"] as const;
await cp("dist", `${out}/static`, {
  recursive: true,
  filter: (file) => !file.endsWith(".map") && !protectedPages.some((page) => path.basename(file) === page + ".html"),
});
const origin = process.env.APP_ORIGIN || (process.env.VERCEL_ENV === "production" ? "https://www.umlpro.app" :
    process.env.VERCEL_GIT_COMMIT_REF === "development" ? "https://dev.umlpro.app" :
    process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "http://localhost:3000");
const headers = policyHeaders(origin);
await Bun.write(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    ...(Object.keys(headers).length ? [{
        src: "^/(?:index|signin|signup|gallery|share|dashboard|editor|account)?(?:\\.html|/)?$",
        headers, continue: true,
    }] : []),
    ...protectedPages.map((page) => ({ src: `^/${page}(?:\\.html|/)$`, dest: `/${page}` })),
    { handle: "filesystem" }, { src: "^/api/billing/webhook$", dest: "/api/billing" }, { src: "^/api/auth/.*$", dest: "/api/auth" },
  ],
  overrides: Object.fromEntries(["signin", "signup", "share", "gallery"].map((page) => [`${page}.html`, { path: page }])),
}));

const functions: Record<string, string> = { "api/security/csp": "src/observability/security.ts", "api/projects": "src/projects/route.ts", "api/chat": "src/assistant/vercel.ts", "api/billing": "src/billing/route.ts", "api/auth": "src/accounts/vercel.ts", "api/account/usage": "src/accounts/usage.ts" };
for (const page of protectedPages) {
  const entry = `${out}/${page}-entry.ts`;
  const html = await Bun.file(`dist/${page}.html`).text();
  await Bun.write(entry, `import { protectedPage } from ${JSON.stringify(path.resolve("src/accounts/access.ts"))};\nimport { verifiedSession } from ${JSON.stringify(path.resolve("src/accounts/server.ts"))};\nexport default { fetch: (req: Request) => protectedPage(req, ${JSON.stringify(page)}, ${JSON.stringify(html)}, verifiedSession) };\n`);
  functions[page] = entry;
}
for (const [name, entry] of Object.entries(functions)) {
  const fn = `${out}/functions/${name}.func`;
  const instrumented = `${out}/${name.replaceAll("/", "-")}-instrumented.ts`;
  await Bun.write(instrumented, `import { nodeMonitoring } from ${JSON.stringify(path.resolve("src/observability/node.ts"))};\nimport handler from ${JSON.stringify(path.resolve(entry))};\nexport default {fetch: nodeMonitoring.wrap(handler.fetch)};\n`);
  const result = await Bun.build({ entrypoints: [instrumented], outdir: fn, naming: "index.mjs", target: "node", format: "esm", external: ["pg-native"], sourcemap: "linked" });
  if (!result.success) throw new Error("Failed to build " + name);
  await rm(instrumented);
  await Bun.write(`${fn}/.vc-config.json`, JSON.stringify({
    runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", supportsResponseStreaming: true, maxDuration: name === "api/chat" ? 300 : 120,
  }));
}
for (const page of protectedPages) await rm(`${out}/${page}-entry.ts`);

await sentryArtifacts(`${out}/functions`);
