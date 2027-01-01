import { useLayoutEffect, useRef, useState } from "react";
import { removeLink, removeNodes, removeNote, swapLink } from "@/lib/edit";
import { groupKeysOf, layout, noteKey, type Box, type Frame, type NoteBox, type Offsets, type Open, type Point } from "@/lib/layout";
import { errorOutline, NOTE_STYLE } from "@/lib/notes";
import { languageOf, type Diagram, type UmlNode, type UmlNote } from "@/lib/uml";
import { ClassBox } from "./ClassBox";
import { DiagramMenu } from "./DiagramMenu";
import { DragDot } from "./DragDot";
import { FrameBox } from "./FrameBox";
import type { Group } from "./GroupDialog";
import { LinkLine, LinkMarkers } from "./LinkLine";
import { NoteCard } from "./NoteCard";
import { NoteLine } from "./NoteLine";

export type View = "edit" | "code" | "inspect";
type Props = {
    fit:boolean;
    onAsk:(id:string)=>void;
    diagram: Diagram;
    offsets: Offsets;
    setOffsets: (edit: (offsets: Offsets) => Offsets, gesture?: object) => void;
    change: (edit: (diagram: Diagram) => Diagram) => void;
    onView: (view: View, nodes: UmlNode[]) => void;
    onEditGroup: (group: Group) => void;
    onEditNote: (note: UmlNote) => void;
    // while two classes are being connected, a click picks one
    onPick?: (id: string) => void;
    picked?: string;
};

export function UmlDiagram({ fit,onAsk,diagram, offsets, setOffsets, change, onView, onEditGroup, onEditNote, onPick, picked }: Props) {
    const { nodes, links, hosts, notes = [] } = diagram;
    const [open, setOpen] = useState<Open>({});
    const [viewport, setViewport] = useState({w:0,h:0});
    const svgRef = useRef<SVGSVGElement>(null);

    useLayoutEffect(() => {
        const parent = svgRef.current!.parentElement!;
        const observer = new ResizeObserver(([entry])=>{
            if(entry)setViewport({w:entry.contentRect.width,h:entry.contentRect.height});
        });
        observer.observe(parent);
        return ()=>observer.disconnect();
    },[]);
    const { boxes, frames, noteBoxes, width, height } = layout(diagram, open, offsets, fit?0:viewport.w);
    const canvasWidth=fit?width:Math.max(width,viewport.w);
    const scale = fit && viewport.w && viewport.h ? Math.min(1,viewport.w/width,viewport.h/height) : 1;

    const toggle = (key: string) => setOpen((o) => ({ ...o, [key]: !o[key] }));
    const find = (id: string) => {
        const box = boxes.find((b) => b.node.id === id);
        if (!box) throw new Error(`UmlDiagram: a link points to "${id}", which is not in nodes`);
        return box;
    };

    const move = (id: string, item: Box | Frame | NoteBox, x: number, y: number, gesture: object) => {
        const old = offsets[id] ?? { x: 0, y: 0 };
        const next = { x: old.x + Math.max(item.min.x, x) - item.x, y: old.y + Math.max(item.min.y, y) - item.y };
        if (next.x !== old.x || next.y !== old.y) setOffsets((o) => ({ ...o, [id]: next }), gesture);
    };

    // the controls that boxes and frames share
    const commonItems = (id: string, list: UmlNode[]) => [
        ...groupItems(list),
        {
            label: list.every(n => n.hiddenFromAI) ? "Show to AI" : "Hide from AI",
            onSelect: () => change(d => ({
                ...d, nodes: d.nodes.map(n => list.includes(n) ? { ...n, hiddenFromAI: !list.every(item => item.hiddenFromAI) || undefined } : n),
            })),
        },
        { label: "Reset position", onSelect: () => setOffsets(({ [id]: _, ...rest }) => rest), disabled: !offsets[id] },
        "separator" as const,
        { label: "Delete", onSelect: () => change((d) => removeNodes(d, list.map((n) => n.id))), danger: true },
    ];
    const groupItems = (list: UmlNode[]) => {
        const keys = list.flatMap((n) => groupKeysOf(n, languageOf(n, hosts)));
        const setAll = (value: boolean) => setOpen((o) => ({ ...o, ...Object.fromEntries(keys.map((key) => [key, value])) }));
        return [
            { label: "Expand all", onSelect: () => setAll(true), disabled: keys.every((k) => open[k]) },
            { label: "Collapse all", onSelect: () => setAll(false), disabled: !keys.some((k) => open[k]) },
        ];
    };

    return (
            <DiagramMenu items={[
                ...groupItems(nodes),
                "separator",
                { label: "Reset positions", onSelect: () => setOffsets(() => ({})), disabled: !Object.keys(offsets).length },
            ]}>
                <svg ref={svgRef} width={canvasWidth*scale} height={height*scale} viewBox={`0 0 ${canvasWidth} ${height}`}
                    className="block mx-auto select-none font-mono text-[13px]">
                    <LinkMarkers />

                    {frames.map((frame) => {
                        const first = frame.nodes[0]!;
                        const edit = () => onEditGroup(frame.language ? { kind: "host", id: first.host } : { kind: "package", name: first.package, host: first.host });

                        return (
                            <DiagramMenu key={frame.id} items={[
                                { label: "Edit", onSelect: edit },
                                { label: "View as code", onSelect: () => onView("code", frame.nodes) },
                                "separator",
                                ...commonItems(frame.id, frame.nodes),
                            ]}>
                                <g data-frame={frame.id} onDoubleClick={edit}>
                                    <FrameBox frame={frame} />
                                    <DragDot x={frame.x} y={frame.y} label={frame.label} onActivate={edit}
                                        onMove={(x, y, gesture) => move(frame.id, frame, x, y, gesture)} />
                                </g>
                            </DiagramMenu>
                        );
                    })}

                    {/* drawn before the boxes, so a link passes behind any box in its way */}
                    {links.map((link) => {
                        const { from, to, type } = link;

                        return (
                            <DiagramMenu key={`${from}-${to}-${type}`} items={[
                                {
                                    label: link.hiddenFromAI ? "Show to AI" : "Hide from AI",
                                    onSelect: () => change(d => ({
                                        ...d, links: d.links.map(l => l === link ? { ...l, hiddenFromAI: !l.hiddenFromAI || undefined } : l),
                                    })),
                                },
                                { label: "Swap direction", onSelect: () => change((d) => swapLink(d, link)) },
                                { label: "Delete", onSelect: () => change((d) => removeLink(d, link)), danger: true },
                            ]}>
                            <g data-link={`${from}-${to}`}>
                                <LinkLine link={link} links={links} from={find(from)} to={find(to)} />
                            </g>
                            </DiagramMenu>
                        );
                    })}

                    {noteBoxes.map((box) => {
                        const about = boxes.find((b) => b.node.id === box.note.on);
                        return about && <NoteLine key={box.note.id} box={box} about={about} />;
                    })}

                    {boxes.map((box) => {
                        return (
                            <DiagramMenu key={box.node.id} items={[
                                { label: "Edit", onSelect: () => onView("edit", [box.node]) },
                                { label: "View as code", onSelect: () => onView("code", [box.node]) },
                                ...(!box.node.hiddenFromAI ? [{label:"Ask assistant",onSelect:()=>onAsk(box.node.id)}]:[]),
                                { label: "Inspect", onSelect: () => onView("inspect", [box.node]) },
                                "separator",
                                ...commonItems(box.node.id, [box.node]),
                            ]}>
                                <g data-node={box.node.id} className={onPick && "cursor-pointer"}
                                    onClick={onPick && (() => onPick(box.node.id))}
                                    onDoubleClick={onPick ? undefined : () => onView("edit", [box.node])}>
                                    <ClassBox box={box} open={open}
                                        outline={picked === box.node.id ? "#2563EB" : errorOutline(box.node.id, notes)}
                                        onToggle={onPick ? undefined : toggle}
                                        onEditTag={onPick ? undefined : (name) => onEditGroup({ kind: "tag", name })} />
                                    <DragDot x={box.x} y={box.y} label={box.node.id}
                                        onActivate={() => (onPick ? onPick(box.node.id) : onView("edit", [box.node]))}
                                        onMove={(x, y, gesture) => move(box.node.id, box, x, y, gesture)} />
                                </g>
                            </DiagramMenu>
                        );
                    })}

                    {noteBoxes.map((box) => {
                        const id = noteKey(box.note);
                        const edit = () => onEditNote(box.note);
                        return (
                            <DiagramMenu key={id} items={[
                                { label: "Edit", onSelect: edit },
                                {
                                    label: box.note.hiddenFromAI ? "Show to AI" : "Hide from AI",
                                    onSelect: () => change(d => ({
                                        ...d, notes: d.notes?.map(n => n === box.note ? { ...n, hiddenFromAI: !n.hiddenFromAI || undefined } : n),
                                    })),
                                },
                                { label: "Reset position", onSelect: () => setOffsets(({ [id]: _, ...rest }) => rest), disabled: !offsets[id] },
                                "separator",
                                { label: "Delete", onSelect: () => change((d) => removeNote(d, box.note.id)), danger: true },
                            ]}>
                                <g data-note={box.note.id} onDoubleClick={edit}>
                                    <NoteCard box={box} />
                                    <DragDot x={box.x} y={box.y} label={`${NOTE_STYLE[box.note.kind].label.toLowerCase()} ${box.lines[0]}`} onActivate={edit}
                                        onMove={(x, y, gesture) => move(id, box, x, y, gesture)} />
                                </g>
                            </DiagramMenu>
                        );
                    })}
                </svg>
            </DiagramMenu>
    );
}
