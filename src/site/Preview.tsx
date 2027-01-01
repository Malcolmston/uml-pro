import { faLayerGroup } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { GalleryItem } from "@/projects/contracts";
import "./preview.css";

export function Preview({ item }: { item: Pick<GalleryItem, "classes" | "preview" | "edges"> }) {
    const n = item.preview.length;
    const positions =
        n === 1
            ? [[166, 90]]
            : n === 2
              ? [
                    [87, 90],
                    [245, 90],
                ]
              : n === 3
                ? [
                      [166, 47],
                      [87, 136],
                      [245, 136],
                  ]
                : [
                      [87, 47],
                      [245, 47],
                      [87, 136],
                      [245, 136],
                  ];
    const point = (i: number) => positions[i]!;
    return (
        <div className="gallery-preview" aria-hidden>
            {n ? (
                <svg viewBox="0 0 332 182">
                    <g stroke="currentColor" strokeWidth="1.6" opacity=".8">
                        {item.edges.map(([a, b], i) => (
                            <line key={i} x1={point(a)[0]} y1={point(a)[1]} x2={point(b)[0]} y2={point(b)[1]} />
                        ))}
                    </g>
                    {item.preview.map((node, i) => (
                        <g key={i} transform={`translate(${point(i)[0]! - 62} ${point(i)[1]! - 31})`}>
                            <rect width="124" height="62" rx="6" fill="white" stroke="currentColor" />
                            <rect width="123" height="23" x=".5" y=".5" rx="5" fill="currentColor" opacity=".1" />
                            <path d="M0 24h124" stroke="currentColor" opacity=".5" />
                            <text x="62" y="16" fill="#212941" fontWeight="650" fontSize="11" textAnchor="middle">
                                {node.id.length > 15 ? node.id.slice(0, 14) + "…" : node.id}
                            </text>
                            {node.fields.map((f, j) => (
                                <text key={j} x="9" y={39 + j * 13} fontSize="10" fontFamily="monospace" fill="#586078">
                                    {f}
                                </text>
                            ))}
                        </g>
                    ))}
                </svg>
            ) : (
                <span>
                    <FontAwesomeIcon icon={faLayerGroup} /> {item.classes ? "Diagram" : "No classes yet"}
                </span>
            )}
        </div>
    );
}
