import { languageById } from "./languages";
import { memberText } from "./members";
import { wrapText } from "./notes";
import { accessorsOf, constructorsOf, languageOf, type Diagram, type Kind, type LanguageId, type Member, type UmlHost, type UmlNode, type UmlNote } from "./uml";

export const STEREOTYPE: Record<Kind, string> = {
    class: "", abstract: "abstract", interface: "interface", enum: "enumeration", record: "record", annotation: "annotation",
};
export const ROW = 20;
export const PAD = 10;
export const TAB = 22; // height of the name tab on a frame
const CHAR = 8.1; // width of one 13px monospace character
const GAP = 80; // between boxes
export const NOTE_HEADER = 28;
export const NOTE_FOLD = 14; // size of the folded corner
export const TAG_GAP = 6;
const INSET = 20; // between a frame and what is in it

export type Point = { x: number; y: number };
export type Offsets = Record<string, Point>;
export type Open = Record<string, boolean>;
export type Row = { member: Member } | { constant: string } | { key: string; label: string };
export type Rect = Point & { width: number; height: number };

export type Box = Rect & { node: UmlNode; language: LanguageId; stereotype: string; header: number; sections: Row[][]; min: Point };
// a host or a package, drawn around its boxes
export type Frame = Rect & { id: string; label: string; language?: LanguageId; tab: number; nodes: UmlNode[]; min: Point };

export type NoteBox = Rect & { note: UmlNote; lines: string[]; min: Point };

export const noteKey = (note: UmlNote) => `note:${note.id}`;
const hostKey = (n: UmlNode) => (n.host ? `host:${n.host}` : "");
const packageKey = (n: UmlNode) => (n.package ? `package:${n.host ?? ""}/${n.package}` : "");
const frameKeys = (n: UmlNode) => [hostKey(n), packageKey(n)].filter(Boolean);

// after an edit, positions follow what was renamed, and those of deleted things are forgotten
export function carryOffsets(before: Diagram, after: Diagram, offsets: Offsets, renamed?: { from: string; to: string }): Offsets {
    if (!Object.keys(offsets).length) return offsets;
    const keysOf = (n: UmlNode) => [n.id, hostKey(n), packageKey(n)];
    const old = new Set(before.nodes.flatMap(keysOf));
    const now = new Set(after.nodes.flatMap(keysOf));
    const kept: Offsets = {};
    const byId = new Map(after.nodes.map((n) => [n.id, n]));
    for (const node of before.nodes) {
        const id = node.id === renamed?.from ? renamed.to : node.id;
        const next = byId.get(id);
        keysOf(node).forEach((key, i) => {
            const to = now.has(key) ? key : next && keysOf(next)[i];
            if (to && offsets[key] && (to === key || !old.has(to))) kept[to] = offsets[key];
        });
    }
    for (const key of (after.notes ?? []).map(noteKey)) if (offsets[key]) kept[key] = offsets[key];
    return kept;
}

const groupKey = (id: string, name: string) => `${id}:${name}`;
export const groupKeysOf = (node: UmlNode, language: LanguageId) =>
    Object.keys(accessorsOf(node, language)).map((name) => groupKey(node.id, name));

// a label has room in front for its arrow
export const textOf = (row: Row) =>
    "constant" in row ? row.constant : "label" in row ? `  ${row.label}` : memberText(row.member);

function sectionsOf(node: UmlNode, language: LanguageId, open: Open, diagram: Diagram): Row[][] {
    const asRows = (members: Member[]): Row[] => members.map((member) => ({ member }));
    const accessors = Object.entries(accessorsOf(node, language)).flatMap(([name, members]): Row[] => {
        if (!members.length) return [];
        const key = groupKey(node.id, name);
        const header = { key, label: `${name} (${members.length})` };
        return [header, ...(open[key] ? asRows(members) : [])];
    });

    return [
        [...(node.constants ?? []).map((constant) => ({ constant })), ...asRows(node.fields ?? [])],
        [...asRows(constructorsOf(node, language, diagram)), ...accessors, ...asRows(node.methods ?? [])],
    ].filter((rows) => rows.length > 0);
}

// something with a size that can be put in a row: a box, a package or a host
type Item = { ids: string[]; level: number; width: number; height: number; place: (x: number, y: number) => void };

// puts each level in its own centered row
function arrange(items: Item[], minWidth = 0) {
    const rows = [...new Set(items.map((i) => i.level))]
        .sort((a, b) => a - b)
        .map((level) => items.filter((i) => i.level === level))
        .map((row) => ({
            row,
            width: row.reduce((sum, i) => sum + i.width, 0) + GAP * (row.length - 1),
            height: Math.max(...row.map((i) => i.height)),
        }));
    const width = Math.max(minWidth, ...rows.map((r) => r.width));

    return {
        width,
        height: rows.reduce((sum, r) => sum + r.height, 0) + GAP * Math.max(0, rows.length - 1),
        place: (x: number, y: number) => {
            for (const { row, width: rowWidth, height } of rows) {
                let left = x + (width - rowWidth) / 2;
                for (const item of row) {
                    item.place(left, y);
                    left += item.width + GAP;
                }
                y += height + GAP;
            }
        },
    };
}

// Chinese, Japanese and Korean characters are wider than the rest
const textWidth = (text: string) => (text.length + (text.match(/[\u2E80-\uFFEF]/g)?.length ?? 0) * 0.7) * CHAR;
export const tagWidth = (tag: string) => textWidth(tag) * (11 / 13) + 14;
const tabWidth = (label: string) => textWidth(label) + PAD * 2;

function frameItem(level: number, label: string, items: Item[]): Item {
    const inner = arrange(items, tabWidth(label) - INSET * 2);
    return {
        ids: items.flatMap((i) => i.ids),
        level,
        width: inner.width + INSET * 2,
        height: inner.height + INSET * 2 + TAB,
        place: (x, y) => inner.place(x + INSET, y + INSET + TAB),
    };
}

// "offsets" holds how far each box, package, host or note was dragged; "within" is
// the whole diagram, when only a part of it is drawn
export function layout(diagram: Diagram, open: Open, offsets: Offsets, minWidth: number, within = diagram) {
    const { nodes, hosts } = diagram;
    const boxes = nodes.map((node): Box => {
        const language = languageOf(node, hosts);
        const sections = sectionsOf(node, language, open, within);
        const stereotype = node.stereotype ?? STEREOTYPE[node.kind];
        const tags = node.tags ?? [];
        const header = (stereotype ? 48 : 30) + (tags.length ? 22 : 0);
        const texts = [node.id, `«${stereotype}»`, ...sections.flat().map(textOf)];
        const depth = frameKeys(node).length;
        return {
            node, language, stereotype, header, sections, x: 0, y: 0,
            width: Math.max(...texts.map(textWidth), tags.reduce((sum, t) => sum + tagWidth(t) + TAG_GAP, 0)) + PAD * 2,
            height: header + sections.reduce((sum, rows) => sum + rows.length * ROW + PAD, 0),
            min: { x: PAD + depth * INSET, y: PAD + depth * (INSET + TAB) },
        };
    });

    const noteBoxes = (diagram.notes ?? []).map((note): NoteBox => {
        const lines = wrapText(note.text);
        return {
            note, lines, x: 0, y: 0, min: { x: PAD, y: PAD },
            width: Math.max(100, ...lines.map(textWidth)) + PAD * 2,
            height: NOTE_HEADER + lines.length * ROW + PAD / 2,
        };
    });
    // a note stands beside what it is about, and one about nothing goes in a last row
    const noteItems = (boxes: NoteBox[], level: number) => boxes.map((box): Item => ({
        ids: [], level, width: box.width, height: box.height,
        place: (x, y) => { box.x = x; box.y = y; },
    }));

    const boxItem = (box: Box): Item => ({
        ids: [box.node.id], level: box.node.level, width: box.width, height: box.height,
        place: (x, y) => { box.x = x; box.y = y; },
    });
    // splits boxes by key; the ones without a key stand on their own
    const grouped = (list: Box[], keyOf: (n: UmlNode) => string, frame: (members: Box[]) => Item, single: (rest: Box[]) => Item[]) => {
        const keys = [...new Set(list.map((b) => keyOf(b.node)).filter(Boolean))];
        return [
            ...keys.map((key) => frame(list.filter((b) => keyOf(b.node) === key))),
            ...single(list.filter((b) => !keyOf(b.node))),
        ];
    };
    const hostLabel = (host: UmlHost) => {
        const { label } = languageById(host.language);
        return host.id === label ? label : `${host.id} «${label}»`;
    };
    const hostOf = (n: UmlNode) => hosts.find((h) => h.id === n.host)!;

    const packageItems = (list: Box[]) => grouped(
        list, packageKey,
        (members) => frameItem(Math.min(...members.map((b) => b.node.level)), members[0]!.node.package!, members.map(boxItem)),
        (rest) => rest.map(boxItem),
    );
    const items = grouped(
        boxes, hostKey,
        (members) => frameItem(hostOf(members[0]!.node).level, hostLabel(hostOf(members[0]!.node)), packageItems(members)),
        packageItems,
    );
    const top = arrange(
        [
            ...items.flatMap((item) => [item, ...noteItems(noteBoxes.filter((b) => b.note.on && item.ids.includes(b.note.on)), item.level)]),
            ...noteItems(noteBoxes.filter((b) => !b.note.on), Number.MAX_SAFE_INTEGER),
        ],
        minWidth - PAD * 2,
    );
    top.place(PAD, PAD);

    for (const box of boxes) {
        for (const key of [box.node.id, ...frameKeys(box.node)]) {
            box.x += offsets[key]?.x ?? 0;
            box.y += offsets[key]?.y ?? 0;
        }
    }

    for (const box of noteBoxes) {
        box.x += offsets[noteKey(box.note)]?.x ?? 0;
        box.y += offsets[noteKey(box.note)]?.y ?? 0;
    }

    const frameAround = (id: string, label: string, members: Box[], inside: Rect[], language?: LanguageId): Frame => {
        const x = Math.min(...inside.map((r) => r.x)) - INSET;
        const y = Math.min(...inside.map((r) => r.y)) - INSET - TAB;
        const right = Math.max(...inside.map((r) => r.x + r.width)) + INSET;
        const bottom = Math.max(...inside.map((r) => r.y + r.height)) + INSET;
        const tab = tabWidth(label);
        const depth = !language && members[0]!.node.host ? 1 : 0;
        return {
            id, label, language, tab, x, y, width: Math.max(tab, right - x), height: bottom - y,
            nodes: members.map((b) => b.node),
            min: { x: PAD + depth * INSET, y: PAD + depth * (INSET + TAB) },
        };
    };
    const framesBy = (keyOf: (n: UmlNode) => string, make: (id: string, members: Box[]) => Frame) =>
        [...new Set(boxes.map((b) => keyOf(b.node)).filter(Boolean))]
            .map((key) => make(key, boxes.filter((b) => keyOf(b.node) === key)));

    const packages = framesBy(packageKey, (id, members) => frameAround(id, members[0]!.node.package!, members, members));
    const hostFrames = framesBy(hostKey, (id, members) => {
        const host = hostOf(members[0]!.node);
        const inside = [...members, ...packages.filter((p) => p.nodes[0]!.host === host.id)];
        return frameAround(id, hostLabel(host), members, inside, host.language);
    });
    const frames = [...hostFrames, ...packages]; // hosts first, so packages are drawn on top

    // keep everything on the canvas, even when a dragged box ends up past the edge
    const all: Rect[] = [...frames, ...boxes, ...noteBoxes];
    const shiftX = Math.max(0, PAD - Math.min(PAD, ...all.map((r) => r.x)));
    const shiftY = Math.max(0, PAD - Math.min(PAD, ...all.map((r) => r.y)));
    for (const rect of all) {
        rect.x += shiftX;
        rect.y += shiftY;
    }

    return {
        boxes,
        frames,
        noteBoxes,
        width: Math.max(0, ...all.map((r) => r.x + r.width)) + PAD,
        height: Math.max(0, ...all.map((r) => r.y + r.height)) + PAD,
    };
}
