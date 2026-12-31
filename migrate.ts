import { getMigrations } from "better-auth/db/migration";
import { projectSchema } from "./src/projects/schema";
import { billingSchema } from "./src/billing/schema";
import { auth, pool } from "./src/accounts/server";

// adds the account tables and columns the database doesn't have yet
const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
await runMigrations();
await pool.query(billingSchema);
await pool.query(projectSchema);
console.log("Created:", toBeCreated.map((t) => t.table).join(", ") || "nothing", "| Changed:", toBeAdded.map((t) => t.table).join(", ") || "nothing");
process.exit();
