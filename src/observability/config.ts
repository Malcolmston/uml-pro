import { safeEnvironment, safeRelease, sampleRate } from "./privacy";

// This is the ONLY environment data made public. The browser DSN is an ingest identifier,
// not the private organization token used to upload build artifacts.
export const publicMonitoringConfig = () => ({
    dsn: process.env.PUBLIC_SENTRY_DSN?.trim() || "",
    environment: safeEnvironment(process.env.SENTRY_ENVIRONMENT || process.env.VERCEL_ENV || process.env.NODE_ENV),
    release: safeRelease(process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA),
    sampleRate: sampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE),
});
