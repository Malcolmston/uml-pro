import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api";
import {freshAgeSeconds} from "./passkeys";
import {passkey} from "@better-auth/passkey";
import {twoFactor} from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import type { z } from "zod";
import { AccountChange, NewAccount } from "./details";
import { recovery,realEmail,type Recovery } from "./recovery";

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
export const passkeyConfig = { rpID: new URL(passkeyOrigin).hostname, origin: passkeyOrigin, rpName: "UML Pro", authenticatorSelection: { residentKey: "required" as const, userVerification: "required" as const } };

export const makeAuth = (database: BetterAuthOptions["database"], googleProvider = google, appleProvider = apple, mail:Recovery|undefined=recovery) => betterAuth({
    database,
    baseURL: { allowedHosts: hosts },
    session: {freshAge:freshAgeSeconds},
    emailAndPassword: { enabled: true, ...(mail?{
        resetPasswordTokenExpiresIn:900,revokeSessionsOnPasswordReset:true,
        sendResetPassword:async({user,token})=>{if(user.emailVerified&&realEmail(user.email))try{await mail.send("reset",user.email,mail.origin+"/signin#reset="+encodeURIComponent(token));}catch{console.error("Recovery email delivery failed");}},
    }:{}) },
    ...(mail?{emailVerification:{expiresIn:900,autoSignInAfterVerification:false,sendVerificationEmail:async({user,url})=>{await mail.send("verify",user.email,url);}}}:{}),
    databaseHooks:{verification:{create:{before:async(v,ctx)=>{
        if(!v.identifier.startsWith("reset-password:"))return;
        if(!mail||!ctx)return false;
        const u=await ctx.context.internalAdapter.findUserById(v.value);
        const credential=await ctx.context.internalAdapter.findCredentialAccount(v.value);
        if(!u?.emailVerified||!realEmail(u.email)||!credential?.password)return false;
    }}}},
    socialProviders: {
        ...(googleProvider ? { google: googleProvider } : {}),
        ...(appleProvider ? { apple: appleProvider } : {}),
    },
    ...(appleProvider ? {trustedOrigins: ["https://appleid.apple.com"]} : {}),
    user: { ...(mail?{changeEmail:{enabled:true,updateEmailWithoutVerification:false,sendChangeEmailConfirmation:async({user,url})=>{await mail.send("change",user.email,url);}}}:{}), additionalFields: { age: { type: "number", required: false }, retentionDays: {type:"number", required:false, defaultValue:0} } },
    plugins: [username(), passkey(passkeyConfig), twoFactor({issuer:"UML Pro",allowPasswordless:false})],
    disabledPaths: ["/sign-in/email",...(!mail?["/request-password-reset","/reset-password","/change-email","/send-verification-email"]:[])],
    // counted in the database, because every server on Vercel has its own memory
    rateLimit: { storage: "database" },
    advanced: { disableOriginCheck: false, useSecureCookies: !!VERCEL, ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
    hooks: {
        before: createAuthMiddleware(async (ctx) => {
            if(ctx.path==="/change-email"){
                if(!mail||!realEmail(String(ctx.body?.newEmail??"")))throw new APIError("BAD_REQUEST",{message:"Enter a real email address."});
                const session=await getAuthoritativeSessionFromCtx(ctx);
                if(!session?.session||Date.now()-new Date(session.session.createdAt).getTime()>5*60*1000)throw new APIError("UNAUTHORIZED",{message:"Sign out and sign back in before changing your recovery email."});
                return {context:{...ctx,body:{...ctx.body,callbackURL:mail.origin+"/account#security"}}};
            }
            if(ctx.path==="/request-password-reset"&&mail)return {context:{...ctx,body:{...ctx.body,redirectTo:mail.origin+"/signin"}}};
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
