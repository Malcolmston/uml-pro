// Build-only source map upload. Credentials are inherited from the environment, never in browser
// definitions, CLI arguments or the repository. Production build remains usable with upload disabled.
export async function sentryArtifacts(directory: string) {
    if (process.env.SENTRY_UPLOAD_SOURCEMAPS !== "true") return;
    if (!process.env.SENTRY_AUTH_TOKEN || !process.env.SENTRY_ORG || !process.env.SENTRY_PROJECT)
        throw new Error("Sentry source-map upload requires SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT");
    const release = process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA;
    const cli = ["./node_modules/.bin/sentry-cli"];
    const run = async (args: string[]) => {
        const result = Bun.spawn([...cli, ...args], { stdout: "inherit", stderr: "inherit" });
        if (await result.exited !== 0) throw new Error("Sentry source-map command failed");
    };
    await run(["sourcemaps", "inject", directory]);
    await run(["sourcemaps", "upload", ...(release ? ["--release", release] : []), directory]);
}
