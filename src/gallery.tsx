import { createRoot } from "react-dom/client";
import { AppBoundary, initBrowserMonitoring } from "./observability/browser";
import { Gallery } from "./site/Gallery";
import "./index.css";
await initBrowserMonitoring();
createRoot(document.getElementById("root")!).render(
    <AppBoundary>
        <Gallery />
    </AppBoundary>,
);
