import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import {passkey} from "@better-auth/passkey";
import {twoFactor} from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import type { z } from "zod";
import { AccountChange, NewAccount } from "./details";

const { VERCEL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;

export function googleCredentials(rawId?: string, rawSecret?: string) {
    const clientId = rawId?.trim(), clientSecret = rawSecret?.trim();
    return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}
export const google = googleCredentials(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
// Apple's secret is a signed, expiring JWT kept server-side only.
export const apple = googleCredentials(process.env.APPLE_CLIENT_ID, process.env.APPLE_CLIENT_SECRET);

const hosts = VERCEL
    ? ["www.umlpro.app", "umlpro.app", "dev.umlpro.app", "uml-pro.vercel.app", "uml-*-malcolms-projects-18e573c3.vercel.app"]
    : ["localhost:*"];

function check<T>(schema: z.ZodType<T>, body: unknown): T {
    const result = schema.safeParse(body);
    if (!result.success) throw new APIError("BAD_REQUEST", { message: result.error.issues[0]!.message });
    return result.data;
}

const passkeyOrigin = VERCEL ? (process.env.VERCEL_ENV === "production" ? "https://www.umlpro.app" : "https://dev.umlpro.app") : "http://localhost:3000";
export const passkeyConfig = { rpID: new URL(passkeyOrigin).hostname, origin: passkeyOrigin, rpName: "UML Pro", authenticatorSelection: { userVerification: "required" as const } };

export const makeAuth = (database: BetterAuthOptions["database"], googleProvider = google, appleProvider = apple) => betterAuth({
    database,
    baseURL: { allowedHosts: hosts },
    emailAndPassword: { enabled: true },
    socialProviders: {
        ...(googleProvider ? { google: googleProvider } : {}),
        ...(appleProvider ? { apple: appleProvider } : {}),
    },
    ...(appleProvider ? {trustedOrigins: ["https://appleid.apple.com"]} : {}),
    user: { additionalFields: { age: { type: "number", required: false }, retentionDays: {type:"number", required:false, defaultValue:0} } },
    plugins: [username(), passkey(passkeyConfig), twoFactor({issuer:"UML Pro",allowPasswordless:false})],
    disabledPaths: ["/sign-in/email"],
    // counted in the database, because every server on Vercel has its own memory
    rateLimit: { storage: "database" },
    advanced: { disableOriginCheck: false, useSecureCookies: !!VERCEL, ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
    hooks: {
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/sign-up/email") {
                const account = check(NewAccount, ctx.body);
                // Better Auth needs an address for everyone; .invalid can never belong to a real person
                return { context: { ...ctx, body: { ...account, email: `${account.username.toLowerCase()}@accounts.invalid` } } };
            }
            if (ctx.path === "/update-user") {
                const change = check(AccountChange, ctx.body);
                // displayUsername keeps the capital letters
                return { context: { ...ctx, body: { ...change, ...(change.username && { displayUsername: change.username }) } } };
            }
        }),
    },
});
