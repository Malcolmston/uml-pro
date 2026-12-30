import { chat } from "./chat";

// the function behind /api/chat on Vercel
export default { fetch: (req: Request) => (req.method === "POST" ? chat(req) : new Response("Use POST", { status: 405 })) };
