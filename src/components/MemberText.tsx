import { ACCESS, modifierColor, NAME_COLOR, typeColor } from "@/lib/members";
import type { Member } from "@/lib/uml";

export function MemberText({ member, x, y }: { member: Member; x: number; y: number }) {
    const { access, mods = [], name, params, type } = member;

    return (
        <text x={x} y={y} fill={NAME_COLOR}
            fontStyle={mods.includes("abstract") ? "italic" : undefined}
            textDecoration={mods.includes("static") ? "underline" : undefined}>
            <tspan fill={ACCESS[access].color}>{ACCESS[access].symbol} </tspan>
            {mods.map((mod) => (
                <tspan key={mod} fill={modifierColor(mod)}>{mod} </tspan>
            ))}
            <tspan>{name}</tspan>
            {params && (
                <>
                    <tspan>(</tspan>
                    {params.map((p, i) => (
                        <tspan key={i}>
                            {i > 0 && ", "}
                            {p.mods?.map((mod) => <tspan key={mod} fill={modifierColor(mod)}>{mod} </tspan>)}
                            {p.name}: <tspan fill={typeColor(p.type)}>{p.type}</tspan>
                        </tspan>
                    ))}
                    <tspan>)</tspan>
                </>
            )}
            {type && (
                <>
                    <tspan>: </tspan>
                    <tspan fill={typeColor(type)}>{type}</tspan>
                </>
            )}
        </text>
    );
}
