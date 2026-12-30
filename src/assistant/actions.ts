import { faBug, faComments, faMagnifyingGlass, faPuzzlePiece, faSpellCheck, faTableLayout } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import errors from "./prompts/errors.md" with { type: "text" };
import explain from "./prompts/explain.md" with { type: "text" };
import layout from "./prompts/layout.md" with { type: "text" };
import missing from "./prompts/missing.md" with { type: "text" };
import review from "./prompts/review.md" with { type: "text" };
import spelling from "./prompts/spelling.md" with { type: "text" };

export const QUICK_ACTIONS = [
    { label: "Check spelling", icon: faSpellCheck, color: "#2563EB", prompt: spelling },
    { label: "Fix errors", icon: faBug, color: "#DC2626", prompt: errors },
    { label: "Review design", icon: faMagnifyingGlass, color: "#7C3AED", prompt: review },
    { label: "Add what's missing", icon: faPuzzlePiece, color: "#059669", prompt: missing },
    { label: "Tidy layout", icon: faTableLayout, color: "#D97706", prompt: layout },
    { label: "Explain", icon: faComments, color: "#0891B2", prompt: explain },
];
