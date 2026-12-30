import { inferAdditionalFields, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./server";

export const account = createAuthClient({ plugins: [usernameClient(), inferAdditionalFields<typeof auth>()] });
