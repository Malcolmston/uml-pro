import { Pool } from "pg"; // Bun.sql isn't available in Vercel's Node functions
import { google, makeAuth } from "./auth";
import {databaseUrlFor} from "./database-config";
import { sessionCheck } from "./session";

export const pool = new Pool({ connectionString: databaseUrlFor(process.env) });
export const auth = makeAuth(pool);

// answers everything under /api/auth
export const accounts = (req: Request) =>
    new URL(req.url).pathname === "/api/auth/options" ? Response.json({ google: !!google }, { headers: { "Cache-Control": "no-store" } }) : auth.handler(req);

export const verifiedSession = sessionCheck(auth);
