import {passkeyClient} from "@better-auth/passkey/client";
import { inferAdditionalFields, usernameClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./server";

export const account = createAuthClient({ plugins: [usernameClient(), passkeyClient(), twoFactorClient(), inferAdditionalFields<typeof auth>()] });
