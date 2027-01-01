import { authAction, cleanLog } from "./activity";
import { requestActor, requestAction } from "./account";
import type * as NodeSDK from "@sentry/node";
import {
    privateDataCollection,
    safeEnvironment,
    safeRelease,
    safeRoute,
    sampleRate,
    scrubEvent,
    scrubSpan,
} from "./privacy";
type SDK = Pick<
    typeof NodeSDK,
    | "logger"
    | "init"
    | "startSpan"
    | "captureException"
    | "flush"
    | "setHttpStatus"
    | "withIsolationScope"
    | "onUncaughtExceptionIntegration"
    | "onUnhandledRejectionIntegration"
>;
type Handler = (req: Request) => Response | Promise<Response>;
export function createMonitoring(Sentry: SDK, flushOnRequest: boolean) {
    const dsn = process.env.SENTRY_DSN?.trim();
    let active = false;
    try {
        if (dsn) {
            const environment = safeEnvironment(
                process.env.SENTRY_ENVIRONMENT || process.env.VERCEL_ENV || process.env.NODE_ENV,
            );
            const release = safeRelease(process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA);
            Sentry.init({
                dsn,
                environment,
                release,
                tracesSampleRate: sampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE),
                defaultIntegrations: false,
                integrations: [Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration()],
                includeLocalVariables: false,
                enableRuntimeChannelInjection: false,
                dataCollection: privateDataCollection,
                traceLifecycle: "stream",
                beforeSendLog: cleanLog,
                beforeSend: (event, hint) => scrubEvent(event, hint) as typeof event,
                beforeSendSpan: (span) => scrubSpan(span, { environment, release }),
                beforeBreadcrumb: () => null,
                tracePropagationTargets: [],
            });
            active = true;
        }
    } catch {
        /* Monitoring initialization is optional. */
    }
    function capture(error: unknown) {
        if (!active) return;
        try {
            Sentry.captureException(error);
        } catch {
            /* Never mask application errors. */
        }
    }
    function wrap(handler: Handler, endpoint?: string): Handler {
        if (!active) return handler;
        return async (req) => {
            const route = endpoint ?? safeRoute(req.url);
            const method = /^(GET|POST|HEAD|OPTIONS|PATCH|PUT|DELETE)$/.test(req.method) ? req.method : "OTHER";
            return Sentry.withIsolationScope(async () => {
                const start = Date.now();
                let status = 500;
                try {
                    return await Sentry.startSpan(
                        { name: method + " " + route, op: "http.server", attributes: { "http.route": route } },
                        async (span) => {
                            const response = await handler(req);
                            status = response.status;
                            Sentry.setHttpStatus(span, response.status);
                            if (response.status >= 500) capture(new Error("HTTP service error"));
                            return response;
                        },
                    );
                } catch (error) {
                    capture(error);
                    throw error;
                } finally {
                    // Frequent background sync reads are covered by sampled spans.
                    if (
                        method !== "GET" ||
                        status >= 400 ||
                        route === "/editor" ||
                        route === "/dashboard" ||
                        route === "/account"
                    ) {
                        try {
                            Sentry.logger.info("api.response", {
                                "app.event": "api.response",
                                "app.route": route,
                                "user.id": requestActor(req.headers),
                                "api.action": requestAction(req.headers) ?? authAction(req.url),
                                "http.request.method": method,
                                "http.response.status_code": status,
                                "duration.ms": Date.now() - start,
                            });
                        } catch {
                            /* Do not block the response. */
                        }
                    }
                    if (flushOnRequest) {
                        try {
                            await Sentry.flush(750);
                        } catch {
                            /* no impact on response */
                        }
                    }
                }
            });
        };
    }
    return { wrap, capture };
}
