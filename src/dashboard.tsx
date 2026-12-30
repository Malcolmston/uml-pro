import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Dashboard } from "./site/Dashboard";
import "./index.css";

const app = <StrictMode><Dashboard /></StrictMode>;
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(app);
