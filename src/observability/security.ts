import { publicMonitoringConfig } from "./config";
import { safeRoute } from "./privacy";

const path = "/api/security/csp";
const group = "csp-endpoint";
const trusted = [
    "https://js.stripe.com",
    "https://checkout.stripe.com",
    "https://api.stripe.com",
    "https://raw.githubusercontent.com",
];
type Config = ReturnType<typeof publicMonitoringConfig>;

// Only server configuration can choose the destination. Never forward a key or URL from a report.
export function securityEndpoint(config: Config) {
    try {
        const dsn = new URL(config.dsn);
        if (
            dsn.protocol !== "https:" ||
            dsn.password ||
            !/^[a-zA-Z0-9]+$/.test(dsn.username) ||
            !/^\/\d+\/?$/.test(dsn.pathname) ||
            !/^o\d+\.ingest(?:\.[a-z]+)?\.sentry\.io$/.test(dsn.hostname) ||
            dsn.port
        )
            return;
        const endpoint = new URL("/api/" + dsn.pathname.split("/")[1] + "/security/", dsn.origin);
        endpoint.searchParams.set("sentry_key", dsn.username);
        endpoint.searchParams.set("sentry_environment", config.environment);
        if (config.release) endpoint.searchParams.set("sentry_release", config.release);
        return endpoint;
    } catch {
        return;
    }
}

export function policyHeaders(origin: string, config = publicMonitoringConfig()): Record<string, string> {
    const endpoint = securityEndpoint(config);
    if (!endpoint || process.env.SENTRY_CSP_REPORTING === "false") return {};
    const url = new URL(path, origin).href;
    return {
        "Content-Security-Policy-Report-Only": [
            "default-src 'self'",
            "base-uri 'self'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "script-src 'self' 'wasm-unsafe-eval' https://js.stripe.com https://checkout.stripe.com",
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self' data:",
            "img-src 'self' data: blob: https://*.stripe.com",
            "worker-src 'self' blob:",
            "frame-src https://*.stripe.com https://*.stripe.network",
            "connect-src 'self' https://raw.githubusercontent.com https://*.stripe.com https://*.stripe.network " +
                endpoint.origin,
            "report-uri " + path,
            "report-to " + group,
        ].join("; "),
        "Report-To": JSON.stringify({ group, max_age: 10886400, endpoints: [{ url }] }),
        "Reporting-Endpoints": group + '="' + url + '"',
    };
}

// Native reports bypass the SDK scrubber. Rebuild a minimal legacy CSP envelope
// from either API. Never relay document parameters, snippets, policies or referrers.
function sanitize(value: unknown, origin: string) {
    if (!value || typeof value !== "object") return;
    const r = value as Record<string, unknown>;
    const document = r["document-uri"] ?? r.documentURL;
    const directive = r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"];
    const blocked = r["blocked-uri"] ?? r.blockedURL;
    if (
        typeof document !== "string" ||
        !URL.canParse(document) ||
        new URL(document).origin !== origin ||
        typeof directive !== "string" ||
        !/^(?:default-src|(?:script|style)-src(?:-elem|-attr)?|(?:connect|img|media|worker|font|frame|manifest|child|object)-src|base-uri|frame-ancestors|form-action)$/.test(
            directive,
        )
    )
        return;
    let target = "https://external.invalid";
    if (typeof blocked === "string") {
        if (["inline", "eval", "wasm-eval", "data", "blob"].includes(blocked)) target = blocked;
        else if (URL.canParse(blocked)) {
            const u = new URL(blocked);
            if (u.origin === origin) target = origin + safeRoute(blocked);
            else if (trusted.includes(u.origin)) target = u.origin;
        }
    }
    return {
        "csp-report": {
            "document-uri": origin + safeRoute(document),
            "blocked-uri": target,
            "effective-directive": directive,
            "violated-directive": directive,
            disposition: "report",
        },
    };
}

const limit = 32768;
export function securityReporter(config = publicMonitoringConfig(), send: typeof fetch = fetch) {
    const endpoint = securityEndpoint(config);
    let minute = 0,
        count = 0;
    return async (req: Request) => {
        const done = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
        if (req.method !== "POST") return done(405);
        if (!endpoint || process.env.SENTRY_CSP_REPORTING === "false") return done(204);
        const type = req.headers.get("content-type")?.split(";")[0]?.trim();
        if (type !== "application/csp-report" && type !== "application/reports+json") return done(415);
        if (!req.body || Number(req.headers.get("content-length")) > limit) return done(413);
        const origin = new URL(req.url).origin;
        if (req.headers.has("origin") && req.headers.get("origin") !== origin) return done(403);
        const reader = req.body.getReader();
        let size = 0;
        const parts: Uint8Array[] = [];
        let reports;
        try {
            while (true) {
                const { value, done: ended } = await reader.read();
                if (ended) break;
                size += value.byteLength;
                if (size > limit) {
                    await reader.cancel();
                    return done(413);
                }
                parts.push(value);
            }
            const body = JSON.parse(Buffer.concat(parts).toString("utf8"));
            const raw: unknown[] = Array.isArray(body)
                ? body.filter((i) => i?.type === "csp-violation").map((i) => i.body)
                : [body?.["csp-report"]];
            reports = raw.map((v) => sanitize(v, origin)).filter(Boolean);
        } catch {
            return done(400);
        }
        const now = Math.floor(Date.now() / 60000);
        if (now !== minute) {
            minute = now;
            count = 0;
        }
        const events = [...new Set(reports.map((r) => JSON.stringify(r)))].slice(0, Math.min(5, 60 - count));
        count += events.length;
        if (!events.length) return done(reports.length ? 429 : 204);
        const results = await Promise.all(
            events.map((body) =>
                send(endpoint, {
                    method: "POST",
                    body,
                    headers: { "Content-Type": "application/csp-report" },
                    redirect: "error",
                    signal: AbortSignal.timeout(3000),
                })
                    .then((r) => r.ok)
                    .catch(() => false),
            ),
        );
        return done(results.every(Boolean) ? 204 : 502);
    };
}
export default { fetch: securityReporter() };
