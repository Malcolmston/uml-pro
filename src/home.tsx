import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Home } from "./site/Home";
import "./index.css";

const app = <StrictMode><Home /></StrictMode>;
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(app);
