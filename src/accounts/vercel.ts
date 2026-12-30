import { accounts } from "./server";

// the function behind /api/auth on Vercel
export default { fetch: accounts };
