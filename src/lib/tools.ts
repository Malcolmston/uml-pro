import {
    faClassSolid, faDashedArrow2, faRegularDiamondCircleArrowRight2, faRegularTriangleCircleArrowRight2, faSolidBracketsCurlyPen,
    faSolidDiamondCircleArrowRight2, faSolidLinkCircleArrowRight2, faSolidTriangleCircleArrowRight2,
} from "@awesome.me/kit-ab2f5093a4/icons/kit/custom";
import { faAbstractClass, faAnnotation, faClass, faEnum, faInterface, faRecord } from "@awesome.me/kit-ab2f5093a4/icons/kit-duotone/custom";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import type { Kind, Relation } from "./uml";

export const KIND_TOOLS: { kind: Kind; label: string; icon: IconDefinition; color: string }[] = [
    { kind: "class", label: "Class", icon: faClass, color: "#2563EB" },
    { kind: "abstract", label: "Abstract class", icon: faAbstractClass, color: "#DB2777" },
    { kind: "interface", label: "Interface", icon: faInterface, color: "#0891B2" },
    { kind: "enum", label: "Enum", icon: faEnum, color: "#D97706" },
    { kind: "record", label: "Record", icon: faRecord, color: "#059669" },
    { kind: "annotation", label: "Annotation", icon: faAnnotation, color: "#7C3AED" },
];

export const RELATION_TOOLS: { type: Relation; label: string; icon: IconDefinition; color: string; steps: [string, string] }[] = [
    { type: "extends", label: "Extends", icon: faRegularTriangleCircleArrowRight2, color: "#4F46E5", steps: ["Click the child class", "Now click its parent"] },
    { type: "implements", label: "Implements", icon: faSolidTriangleCircleArrowRight2, color: "#0284C7", steps: ["Click the class", "Now click the interface"] },
    { type: "composition", label: "Composition", icon: faSolidDiamondCircleArrowRight2, color: "#E11D48", steps: ["Click the owner", "Now click the part it owns"] },
    { type: "aggregation", label: "Aggregation", icon: faRegularDiamondCircleArrowRight2, color: "#EA580C", steps: ["Click the group", "Now click the member"] },
    { type: "association", label: "Association", icon: faSolidLinkCircleArrowRight2, color: "#16A34A", steps: ["Click the first class", "Now click the class it knows about"] },
    { type: "dependency", label: "Dependency", icon: faDashedArrow2, color: "#9333EA", steps: ["Click the class", "Now click the class it uses"] },
];

export const CODE_ICON = faSolidBracketsCurlyPen;
export const APP_ICON = faClassSolid;
