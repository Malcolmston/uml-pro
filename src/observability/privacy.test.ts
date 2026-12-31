import { describe, expect, test } from "bun:test";
import type { Event, EventHint, StreamedSpanJSON } from "@sentry/core";
import { privateDataCollection, safeRoute, sampleRate, safeRelease, scrubEvent, scrubSpan } from "./privacy";
describe("privacy-first Sentry telemetry", () => {
    test("only whitelisted route labels can leave the app", () => {
        expect(safeRoute("https://www.umlpro.app/editor?project=SECRET#diagram")).toBe("/editor");
        expect(safeRoute("/api/auth/callback/google?code=SECRET")).toBe("/api/auth");
        expect(safeRoute("/private/SECRET")).toBe("/other");
    });
    test("all sensitive collection categories explicitly disabled", () => {
        expect(privateDataCollection.userInfo).toBe(false);
        expect(privateDataCollection.httpHeaders).toBe(false);
        expect(privateDataCollection.cookies).toBe(false);
        expect(privateDataCollection.httpBodies).toEqual([]);
        expect(privateDataCollection.genAI).toEqual({ inputs: false, outputs: false });
        expect(privateDataCollection.stackFrameVariables).toBe(false);
    });
    test("errors retain basic stack structure without sensitive messages, auth, source or attached payload", () => {
        const event: Event = {
            message: "SECRET", transaction: "/editor?token=SECRET", user: { email: "SECRET" },
            request: { url: "/api/auth?code=SECRET", headers: { Authorization: "SECRET" }, data: "SECRET" },
            extra: { diagram: "SECRET" }, tags: { private: "SECRET" }, breadcrumbs: [{ message: "SECRET" }],
            exception: { values: [{ type: "TypeError", value: "SECRET", stacktrace: { frames: [{ filename: "https://umlpro.app/chunk-abc.js?SECRET", lineno: 42, colno: 2, context_line: "SECRET", function: "SECRET", vars: { password: "SECRET" } }] } }] },
            contexts: { trace: { trace_id: "trace-id", span_id: "span-id", op: "http.server", data: { sql: "SECRET" } }, private: { token: "SECRET" } },
        };
        const hint: EventHint = { attachments: [{ filename: "chat.txt", data: "SECRET" }] };
        const scrubbed = scrubEvent(event, hint);
        expect(JSON.stringify(scrubbed)).not.toContain("SECRET");
        expect(scrubbed.exception?.values?.[0]?.stacktrace?.frames?.[0]).toMatchObject({ filename: "app:///chunk-abc.js", lineno: 42, colno: 2 });
        expect(hint.attachments).toEqual([]);
    });
    test("span data allowlists only route, operation and numeric timings/status", () => {
        const span: StreamedSpanJSON = {
            trace_id: "trace", span_id: "span", name: "POST /api/chat?token=SECRET",
            status: "ok", is_segment: true, start_timestamp: 1, end_timestamp: 2,
            attributes: { "sentry.op": "http.server", "http.response.status_code": 200, "http.route": "/api/chat?token=SECRET", "gen_ai.input.messages": "SECRET", "db.query.text": "SECRET" },
        };
        const result = scrubSpan(span);
        expect(result.name).toBe("POST /api/chat");
        expect(result.attributes["http.response.status_code"]).toBe(200);
        expect(JSON.stringify(result)).not.toContain("SECRET");
    });
    test("span environment and release come only from validated deployment config", () => {
        const span: StreamedSpanJSON = {
            trace_id: "trace", span_id: "span", name: "GET /dashboard?SECRET",
            status: "ok", is_segment: true, start_timestamp: 1, end_timestamp: 2,
            attributes: { "sentry.op": "http.server", "sentry.environment": "SECRET", "sentry.release": "SECRET", "user.email": "SECRET" },
        };
        const scrubbed = scrubSpan(span, { environment: "preview", release: "3618e6e" });
        expect(scrubbed.attributes["sentry.environment"]).toBe("preview");
        expect(scrubbed.attributes["sentry.release"]).toBe("3618e6e");
        expect(JSON.stringify(scrubbed)).not.toContain("SECRET");
        const missing = scrubSpan(span);
        expect(missing.attributes["sentry.environment"]).toBeUndefined();
        expect(missing.attributes["sentry.release"]).toBeUndefined();
        const invalid = scrubSpan(span, { environment: "SECRET", release: "https://example.com/SECRET" });
        expect(invalid.attributes["sentry.environment"]).toBe("development");
        expect(invalid.attributes["sentry.release"]).toBeUndefined();
        expect(JSON.stringify(invalid)).not.toContain("SECRET");
    });
    test("invalid sampling and release settings fail safely", () => {
        expect(sampleRate(undefined)).toBe(0.10);
        expect(sampleRate("0")).toBe(0);
        expect(sampleRate("2")).toBe(0.10);
        expect(sampleRate("NaN")).toBe(0.10);
        expect(safeRelease("https://example.com/secret")).toBeUndefined();
    });
});
