import * as Sentry from "@sentry/node";
import { createMonitoring } from "./server-core";
export const nodeMonitoring = createMonitoring(Sentry, true);
