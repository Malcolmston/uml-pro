import { languageById } from "@/lib/languages";
import { PAD, TAB, type Frame } from "@/lib/layout";

const PACKAGE_COLOR = "#64748B";

// how a host or package looks, in the diagram and in a preview
export function FrameBox({ frame }: { frame: Frame }) {
    const stroke = frame.language ? languageById(frame.language).color : PACKAGE_COLOR;
    const fill = `color-mix(in srgb, ${stroke} 6%, white)`;

    return (
        <>
            <rect x={frame.x} y={frame.y + TAB} width={frame.width} height={frame.height - TAB} fill={fill} stroke={stroke} />
            <rect x={frame.x} y={frame.y} width={frame.tab} height={TAB} fill={fill} stroke={stroke} />
            <text x={frame.x + PAD} y={frame.y + 15} fill={stroke} fontWeight={frame.language && "bold"}>{frame.label}</text>
        </>
    );
}
