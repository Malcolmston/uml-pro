import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Home } from "./site/Home";
import "./index.css";

const app = <StrictMode><Home /></StrictMode>;
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(<AppBoundary>{app}</AppBoundary>);
