import { chat } from "./chat";
import { authenticatedChat } from "../accounts/access";
import { verifiedSession } from "../accounts/server";

export default { fetch: (req: Request) => authenticatedChat(req, verifiedSession, chat) };
