import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SignUp } from "./site/SignUp";
import "./index.css";

const app = <StrictMode><SignUp /></StrictMode>;
(import.meta.hot.data.root ??= createRoot(document.getElementById("root")!)).render(app);
