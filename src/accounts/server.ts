import { Pool } from "pg"; // Bun.sql isn't available in Vercel's Node functions
import { google, makeAuth } from "./auth";

export const auth = makeAuth(new Pool({ connectionString: process.env.DATABASE_URL }));

// answers everything under /api/auth
export const accounts = (req: Request) =>
    new URL(req.url).pathname === "/api/auth/options" ? Response.json({ google: !!google }) : auth.handler(req);

export const verifiedSession = (headers: Headers) => auth.api.getSession({ headers, query: { disableCookieCache: true } });
