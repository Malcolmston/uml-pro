import { Pool } from "pg"; // Bun.sql isn't available in Vercel's Node functions
import { apple, google, makeAuth, passkeyConfig } from "./auth";
import {databaseUrlFor} from "./database-config";
import { recovery } from "./recovery";
import {bindActor} from "../observability/account";
import { sessionCheck } from "./session";

export const pool = new Pool({ connectionString: databaseUrlFor(process.env) });
export const auth = makeAuth(pool);

// answers everything under /api/auth
export const accounts = (req: Request) =>
    new URL(req.url).pathname === "/api/auth/options" ? Response.json({ recovery: !!recovery && new URL(req.url).origin===recovery.origin, google: !!google, apple: !!apple && new URL(req.url).protocol === "https:" && new URL(req.url).hostname === passkeyConfig.rpID, passkey: new URL(req.url).hostname === passkeyConfig.rpID }, { headers: { "Cache-Control": "no-store" } }) : auth.handler(req);

const verify = sessionCheck(auth);
export async function verifiedSession(headers: Headers) {
    const session = await verify(headers);
    if(session) bindActor(headers,session.user.id);
    return session;
}
