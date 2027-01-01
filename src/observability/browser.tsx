import { config as configureValidation } from "zod/v4/core";
import { cleanLog } from "./activity";
import { observeInteractions, currentActor } from "./interaction";
import * as Sentry from "@sentry/react";
import type { ReactNode } from "react";
import { privateDataCollection, safeEnvironment, safeRelease, safeRoute, scrubEvent, scrubSpan } from "./privacy";

// Run before browser schemas are constructed. Zod's default JIT probe uses
// new Function even on a page that never parses user input.
configureValidation({ jitless: true });

type BrowserConfig = { dsn: string; environment: string; release?: string; sampleRate: number };
declare const __UML_MONITORING_CONFIG__: BrowserConfig;
let started = false;
export async function initBrowserMonitoring() {
    if (started) return;
    started = true;
    try {
        const cfg: BrowserConfig =
            typeof __UML_MONITORING_CONFIG__ !== "undefined"
                ? __UML_MONITORING_CONFIG__
                : await fetch("/api/observability/config", {
                      cache: "no-store",
                      signal: AbortSignal.timeout(1500),
                  }).then((r) => r.json());
        if (!cfg.dsn) return;
        const environment = safeEnvironment(cfg.environment);
        const release = safeRelease(cfg.release);
        Sentry.init({
            dsn: cfg.dsn,
            environment,
            release,
            tracesSampleRate: cfg.sampleRate,
            dataCollection: privateDataCollection,
            defaultIntegrations: false,
            integrations: [
                Sentry.globalHandlersIntegration(),
                Sentry.browserApiErrorsIntegration(),
                Sentry.browserTracingIntegration({
                    beforeStartSpan: (span) => ({ ...span, name: safeRoute(location.pathname) }),
                    traceFetch: true,
                    traceXHR: false,
                    enableInp: false,
                    enableLongAnimationFrame: false,
                }),
            ],
            tracePropagationTargets: [],
            traceLifecycle: "stream",
            beforeSendLog: cleanLog,
            beforeSend: (event, hint) => scrubEvent(event, hint, currentActor()) as typeof event,
            beforeSendSpan: (span) => scrubSpan(span, { environment, release }),
            beforeBreadcrumb: () => null,
            replaysSessionSampleRate: 0,
            replaysOnErrorSampleRate: 0,
        });
        observeInteractions();
    } catch {
        /* Monitoring must never block rendering. */
    }
}

export function AppBoundary({ children }: { children: ReactNode }) {
    return (
        <Sentry.ErrorBoundary
            fallback={
                <main className="min-h-screen grid place-content-center p-8 text-center">
                    <h1>Something went wrong</h1>
                    <p>Reload the page to continue.</p>
                    <button className="mt-4 underline" onClick={() => location.reload()}>
                        Reload page
                    </button>
                </main>
            }
        >
            {children}
        </Sentry.ErrorBoundary>
    );
}
