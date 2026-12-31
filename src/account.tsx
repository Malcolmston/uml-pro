import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SettingsPage } from "./site/SettingsPage";
import { RequireSession } from "./accounts/RequireSession";
import "./index.css";
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(<AppBoundary><StrictMode><RequireSession><SettingsPage /></RequireSession></StrictMode></AppBoundary>);
