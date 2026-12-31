import tailwind from "bun-plugin-tailwind";
import browserStubs from "./browser-stubs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { publicMonitoringConfig } from "./src/observability/config";
import { sentryArtifacts } from "./sentry-artifacts";

const outdir = path.join(process.cwd(), "dist");
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind, browserStubs],
  minify: true,
  target: "browser",
  sourcemap: "linked",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    "__UML_MONITORING_CONFIG__": JSON.stringify(publicMonitoringConfig()),
  },
});

for (const output of result.outputs) {
  console.log(` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`);
}

if (!result.success) throw new Error("Failed to build browser assets");
await sentryArtifacts(outdir);
