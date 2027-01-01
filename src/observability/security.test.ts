import { expect, test } from "bun:test";
import { policyHeaders, securityEndpoint, securityReporter } from "./security";

const config = {
    dsn: "https://publickey@o123.ingest.us.sentry.io/456",
    environment: "test",
    release: "v1",
    sampleRate: 0,
};
const origin = "https://www.umlpro.app";
test("report-only headers target the app and the configured regional security endpoint", () => {
    const headers = policyHeaders(origin, config);
    expect(headers["Content-Security-Policy"]).toBeUndefined();
    expect(headers["Content-Security-Policy-Report-Only"]).toContain(
        "report-uri /api/security/csp; report-to csp-endpoint",
    );
    expect(headers["Reporting-Endpoints"]).toContain(origin + "/api/security/csp");
    expect(JSON.parse(headers["Report-To"]!).group).toBe("csp-endpoint");
    expect(JSON.stringify(headers)).not.toContain("publickey");
    expect(securityEndpoint(config)?.href).toBe(
        "https://o123.ingest.us.sentry.io/api/456/security/?sentry_key=publickey&sentry_environment=test&sentry_release=v1",
    );
    for (const dsn of ["", "not a URL", "https://key@invalid.example/123", "https://key:pass@o1.ingest.sentry.io/123"])
        expect(policyHeaders(origin, { ...config, dsn })).toEqual({});
});
test("both browser formats are normalized without sending personal or diagram data", async () => {
    const sent: string[] = [];
    const relay = securityReporter(
        config,
        Object.assign(
            async (_: unknown, init?: RequestInit) => {
                sent.push(String(init?.body));
                return new Response(null, { status: 204 });
            },
            { preconnect: fetch.preconnect },
        ),
    );
    const post = (data: unknown, type = "application/csp-report") =>
        relay(
            new Request(origin + "/api/security/csp", {
                method: "POST",
                headers: { "content-type": type, origin },
                body: JSON.stringify(data),
            }),
        );
    const old = {
        "csp-report": {
            "document-uri": origin + "/editor?project=SECRET",
            "effective-directive": "script-src",
            "blocked-uri": "https://SECRET.example/a",
            "script-sample": "SECRET",
            referrer: "SECRET",
        },
    };
    expect((await post(old)).status).toBe(204);
    const report = {
        type: "csp-violation",
        body: {
            documentURL: origin + "/account#SECRET",
            blockedURL: "inline",
            effectiveDirective: "style-src",
            sample: "SECRET",
        },
    };
    expect((await post([report, report], "application/reports+json")).status).toBe(204);
    await post(
        [{ ...report, body: { ...report.body, documentURL: "https://example.org/x" } }],
        "application/reports+json",
    );
    expect((await post(old, "text/plain")).status).toBe(415);
    expect((await post("a".repeat(33000))).status).toBe(413);
    expect(sent.length).toBe(2);
    expect(sent.join("")).not.toContain("SECRET");
    expect(sent[0]).toContain("/editor");
    expect(sent[1]).toContain("/account");
});
