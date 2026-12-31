import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SignIn } from "./site/SignIn";
import "./index.css";

const app = <StrictMode><SignIn /></StrictMode>;
await initBrowserMonitoring();
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(<AppBoundary>{app}</AppBoundary>);
