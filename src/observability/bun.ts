import * as Sentry from "@sentry/bun";
import { createMonitoring } from "./server-core";
export const bunMonitoring = createMonitoring(Sentry, false);
