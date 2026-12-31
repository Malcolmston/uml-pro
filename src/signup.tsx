import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SignUp } from "./site/SignUp";
import "./index.css";

const app = <StrictMode><SignUp /></StrictMode>;
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(<AppBoundary>{app}</AppBoundary>);
