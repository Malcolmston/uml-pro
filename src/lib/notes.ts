import { faCircleExclamation, faNoteSticky } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import type { UmlNote } from "./uml";

export const NOTE_STYLE = {
    note: { label: "Note", icon: faNoteSticky, color: "#A16207", fill: "#FEF9C3" },
    error: { label: "Error", icon: faCircleExclamation, color: "#DC2626", fill: "#FEE2E2" },
} satisfies Record<UmlNote["kind"], unknown>;

const TAG_COLORS = ["#2563EB", "#059669", "#C2410C", "#7C3AED", "#BE185D", "#0E7490", "#A16207", "#4D7C0F"];
// the same tag has the same color everywhere
export const tagColor = (tag: string) => TAG_COLORS[[...tag].reduce((sum, c) => sum * 31 + c.codePointAt(0)!, 7) % TAG_COLORS.length]!;

export const readTags = (text: string) => [...new Set(text.split(",").map((t) => t.trim()).filter(Boolean))];

const LINE = 32; // characters
export function wrapText(text: string): string[] {
    return text.trim().split("\n").flatMap((paragraph) => {
        const lines = [""];
        for (const word of paragraph.split(/\s+/).flatMap((w) => w.match(new RegExp(`.{1,${LINE}}`, "gu")) ?? [""])) {
            const joined = `${lines.at(-1)} ${word}`.trim();
            if (joined.length <= LINE) lines[lines.length - 1] = joined;
            else lines.push(word);
        }
        return lines;
    });
}

// a class with an error on it has a red border
export const errorOutline = (id: string, notes: UmlNote[]) =>
    (notes.some((n) => n.kind === "error" && n.on === id) ? NOTE_STYLE.error.color : undefined);
