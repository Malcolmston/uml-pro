import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ProjectGate } from "./projects/ProjectGate";
import { RequireSession } from "./accounts/RequireSession";
import { guestDemo } from "./accounts/access";

const elem = document.getElementById("root")!;
const app = (
  <StrictMode>
    {guestDemo(new URL(location.href)) ? <App /> : <RequireSession><ProjectGate /></RequireSession>}
  </StrictMode>
);

// https://bun.com/docs/bundler/hot-reloading#import-meta-hot-data
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(elem)).render(<AppBoundary>{app}</AppBoundary>);
