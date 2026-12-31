import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Dashboard } from "./site/Dashboard";
import "./index.css";
import { RequireSession } from "./accounts/RequireSession";

const app = <StrictMode><RequireSession><Dashboard /></RequireSession></StrictMode>;
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(<AppBoundary>{app}</AppBoundary>);
