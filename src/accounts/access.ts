type SessionCheck = (headers: Headers) => Promise<unknown>;
export const guestDemo = (url: URL) => url.searchParams.has("demo") && !url.searchParams.has("project");
const privateHeaders = { "Cache-Control": "private, no-store", "Vary": "Cookie" };

export async function protectedPage(req: Request, page: "dashboard" | "editor" | "account", html: string, session: SessionCheck): Promise<Response> {
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const url = new URL(req.url);
    if (!(page === "editor" && guestDemo(url))) {
        try {
            if (!await session(req.headers)) {
                const next = "/" + page + url.search;
                return new Response(null, { status: 302, headers: { ...privateHeaders, Location: "/signin?next=" + encodeURIComponent(next) } });
            }
        } catch {
            return new Response("Unable to verify your session. Please try again.", { status: 503, headers: privateHeaders });
        }
    }
    return new Response(req.method === "HEAD" ? null : html.replace(/(href|src)="\.\//g, '$1="/'), { headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" } });
}

export async function authenticatedChat(req: Request, session: SessionCheck, handler: (req: Request) => Promise<Response>) {
    if (req.method !== "POST") return new Response("Use POST", { status: 405 });
    try {
        if (!await session(req.headers)) return new Response("Sign in to use the assistant.", { status: 401, headers: privateHeaders });
    } catch {
        return new Response("Unable to verify your session.", { status: 503, headers: privateHeaders });
    }
    return handler(req);
}
