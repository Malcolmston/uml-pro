import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faMagnifyingGlass,
    faLink,
    faArrowLeft,
    faLayerGroup,
    faPlus,
    faMinus,
    faStar,
} from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { DiagramPicture } from "@/components/DiagramPicture";
import { Choice } from "@/components/ui/select";
import { galleryDocument, galleryItems } from "@/projects/client";
import type { GalleryItem, GalleryResult, GalleryDocument } from "@/projects/contracts";
import { GalleryActions } from "./GalleryActions";
import { ProjectError } from "@/projects/client";
import { signInPath } from "./post-signin";
import { Header } from "./Header";
import { Page } from "./Page";
import "./gallery.css";

const date = (stamp: number) =>
    new Date(stamp).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const author = (username: string | null) => (username ? "@" + username : "UML Pro member");
function Artwork() {
    return (
        <svg className="gallery-art" viewBox="0 0 380 170" fill="none" aria-hidden>
            <g stroke="#baaaff" strokeWidth="1.6">
                <path d="M47 20V9H0m47 130v22h68m140-153h-51v16m123 125v14h53M90 83h54m87 0h31V41h31m-31 42v46h31" />
                <path d="m134 78 10 5-10 5zM257 83l5-6 5 6-5 6z" fill="#d1c6ff" />
            </g>
            {[
                [2, 51],
                [144, 48],
                [292, 9],
                [292, 97],
            ].map(([x, y], i) => (
                <g transform={`translate(${x} ${y})`} key={i}>
                    <rect
                        width="86"
                        height="64"
                        rx="8"
                        stroke="#ebe7ff"
                        strokeWidth="1.5"
                        fill={i === 1 ? "#fff" : "#6550c2"}
                    />
                    <path d="M0 23h86" stroke={i === 1 ? "#d9cef9" : "#bdb0ff"} />
                    <g stroke={i === 1 ? "#7158d3" : "#eceaff"} strokeWidth="3.4" strokeLinecap="round">
                        <path d="M12 12h34" />
                        <path d="M12 35h4m8 0h34M12 47h4m8 0h19" opacity=".7" />
                    </g>
                </g>
            ))}
        </svg>
    );
}
function Preview({ item }: { item: GalleryItem }) {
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
function Summary({ project: p }: { project: GalleryItem | GalleryDocument }) {
    return (
        <div className="gallery-byline">
            <span>{author(p.author)}</span>
            <span>{date(p.updated)}</span>
        </div>
    );
}
function Library() {
    const starred = new URLSearchParams(location.search).has("starred");
    const [q, setQ] = useState(""),
        [sort, setSort] = useState("recent"),
        [page, setPage] = useState(0);
    const [data, setData] = useState<GalleryResult>(),
        [failed, setFailed] = useState(false),
        [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const ctrl = new AbortController();
        setFailed(false);
        setData(undefined);
        const timer = setTimeout(
            () =>
                galleryItems(q, page, sort, ctrl.signal, starred)
                    .then((r) => {
                        if (!ctrl.signal.aborted) setData(r);
                    })
                    .catch((e) => {
                        if (ctrl.signal.aborted) return;
                        if (e instanceof ProjectError && e.status === 401)
                            location.assign(signInPath("/gallery?starred"));
                        else setFailed(true);
                    }),
            q ? 240 : 0,
        );
        return () => {
            ctrl.abort();
            clearTimeout(timer);
        };
    }, [q, page, sort, attempt, starred]);
    return (
        <main className="gallery-wrap">
            <section className="gallery-banner">
                <div>
                    <h1>{starred ? "Starred projects" : "Project gallery"}</h1>
                    <p>
                        {starred
                            ? "Your personal collection of public diagrams."
                            : "Explore public diagrams shared by the UML Pro community."}
                    </p>
                </div>
                <Artwork />
            </section>
            <div className="gallery-tools">
                <label className="gallery-search">
                    <FontAwesomeIcon icon={faMagnifyingGlass} />
                    <input
                        type="search"
                        aria-label="Search public projects"
                        maxLength={100}
                        value={q}
                        placeholder="Search projects or creators"
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(0);
                        }}
                    />
                </label>
                <a
                    href={starred ? "/gallery" : "/gallery?starred"}
                    className="gallery-filter"
                    aria-current={starred ? "page" : undefined}
                >
                    <FontAwesomeIcon icon={faStar} /> {starred ? "All projects" : "Starred"}
                </a>
                <Choice
                    aria-label="Sort gallery"
                    value={sort}
                    onValueChange={(v) => {
                        setSort(v);
                        setPage(0);
                    }}
                    className="h-11 w-auto rounded-xl bg-white px-4"
                >
                    <option value="recent">Recently updated</option>
                    <option value="stars">Most starred</option>
                    <option value="classes">Most classes</option>
                </Choice>
            </div>
            {failed ? (
                <div role="alert" className="gallery-empty">
                    The gallery couldn’t load. <button onClick={() => setAttempt((a) => a + 1)}>Try again</button>
                </div>
            ) : !data ? (
                <p role="status" className="py-8">
                    Loading public projects…
                </p>
            ) : data.items.length ? (
                <ul className="gallery-list">
                    {data.items.map((item) => (
                        <li key={item.id} className="gallery-card">
                            <a href={"/gallery?id=" + item.id} className="gallery-open">
                                <Preview item={item} />
                                <div className="gallery-copy">
                                    <h2>{item.name}</h2>
                                    <p>
                                        {item.description ||
                                            `${item.classes} ${item.classes === 1 ? "class" : "classes"} · ${item.relationships} ${item.relationships === 1 ? "relationship" : "relationships"}`}
                                    </p>
                                    <Summary project={item} />
                                </div>
                            </a>
                            <GalleryActions
                                project={item}
                                onStar={(state) => {
                                    if (starred && !state.starred) {
                                        if (data.items.length === 1 && page > 0) setPage(page - 1);
                                        else setAttempt((v) => v + 1);
                                    } else
                                        setData(
                                            (prev) =>
                                                prev && {
                                                    ...prev,
                                                    items: prev.items.map((it) =>
                                                        it.id === item.id ? { ...it, ...state } : it,
                                                    ),
                                                },
                                        );
                                }}
                            />
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="gallery-empty">
                    <FontAwesomeIcon icon={faLayerGroup} />
                    <h2>
                        {q
                            ? "No matching projects"
                            : page
                              ? "No more projects"
                              : starred
                                ? "No stars yet"
                                : "Share the first project"}
                    </h2>
                    {q ? (
                        <>
                            <p>Try another project name or username.</p>
                            <button
                                onClick={() => {
                                    setQ("");
                                    setPage(0);
                                }}
                            >
                                Clear search
                            </button>
                        </>
                    ) : starred && !page ? (
                        <>
                            <p>Star a public diagram to find it here.</p>
                            <a className="site-button site-button-primary" href="/gallery">
                                Explore projects
                            </a>
                        </>
                    ) : (
                        !page && (
                            <>
                                <p>
                                    Open a project’s sharing settings and choose Publish to gallery. Private projects
                                    and unlisted links stay out of this collection.
                                </p>
                                <a className="site-button site-button-primary" href="/dashboard">
                                    Go to workspace →
                                </a>
                            </>
                        )
                    )}
                </div>
            )}
            {data && (data.hasMore || page > 0) && (
                <nav aria-label="Gallery pages" className="gallery-pages">
                    <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                        ← Previous
                    </button>
                    <span>Page {page + 1}</span>
                    <button disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)}>
                        Next →
                    </button>
                </nav>
            )}
        </main>
    );
}
function PublicProject({ id }: { id: string }) {
    const [doc, setDoc] = useState<GalleryDocument>(),
        [failed, setFailed] = useState(false),
        [zoom, setZoom] = useState(1),
        [copied, setCopied] = useState("");
    useEffect(() => {
        let live = true;
        galleryDocument(id)
            .then((d) => {
                if (live) {
                    setDoc(d);
                    document.title = d.name + " | UML Pro Gallery";
                }
            })
            .catch(() => {
                if (live) setFailed(true);
            });
        return () => {
            live = false;
        };
    }, [id]);
    return (
        <main className="gallery-wrap">
            <a href="/gallery" className="gallery-back">
                <FontAwesomeIcon icon={faArrowLeft} /> Project gallery
            </a>
            {failed ? (
                <div className="gallery-empty" role="alert">
                    <h1>Project unavailable</h1>
                    <p>It may be private or removed.</p>
                </div>
            ) : !doc ? (
                <p role="status">Loading diagram…</p>
            ) : (
                <>
                    <div className="gallery-detail">
                        <div>
                            <h1>{doc.name}</h1>
                            <Summary project={doc} />
                            {doc.source && (
                                <a href={"/gallery?id=" + doc.source.id} className="gallery-back mt-2">
                                    Forked from {author(doc.source.author)} / {doc.source.name}
                                </a>
                            )}
                        </div>
                        <div className="gallery-detail-buttons">
                            <GalleryActions project={doc} onStar={(state) => setDoc({ ...doc, ...state })} />
                            <button
                                className="site-button site-button-outline"
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(location.origin + "/gallery?id=" + id);
                                        setCopied("Link copied");
                                    } catch {
                                        setCopied("Copy the URL in your address bar");
                                    }
                                }}
                            >
                                <FontAwesomeIcon icon={faLink} />
                                {copied || "Copy link"}
                            </button>
                        </div>
                    </div>
                    {doc.description && <p className="gallery-description">{doc.description}</p>}
                    <section className="gallery-frame" aria-label="Read-only diagram">
                        <div className="gallery-controls">
                            <span>
                                Read-only · {doc.classes} {doc.classes === 1 ? "class" : "classes"} ·{" "}
                                {doc.relationships} {doc.relationships === 1 ? "relationship" : "relationships"}
                            </span>
                            <div>
                                <button
                                    aria-label="Zoom out"
                                    disabled={zoom <= 1}
                                    onClick={() => setZoom((z) => Math.max(1, z / 1.5))}
                                >
                                    <FontAwesomeIcon icon={faMinus} />
                                </button>
                                <button onClick={() => setZoom(1)}>Fit</button>
                                <button
                                    aria-label="Zoom in"
                                    disabled={zoom >= 16}
                                    onClick={() => setZoom((z) => z * 1.5)}
                                >
                                    <FontAwesomeIcon icon={faPlus} />
                                </button>
                            </div>
                        </div>
                        <div className="gallery-canvas diagram-grid" tabIndex={0}>
                            {!doc.classes && !doc.snapshot.diagram.notes?.length ? (
                                <p>This diagram is empty.</p>
                            ) : (
                                <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%", padding: 24 }}>
                                    <DiagramPicture
                                        diagram={doc.snapshot.diagram}
                                        offsets={doc.snapshot.offsets}
                                        className="h-full w-full"
                                    />
                                </div>
                            )}
                        </div>
                    </section>
                </>
            )}
        </main>
    );
}
export function Gallery() {
    const id = new URLSearchParams(location.search).get("id");
    useEffect(() => {
        const reload = (e: PageTransitionEvent) => {
            if (e.persisted) location.reload();
        };
        window.addEventListener("pageshow", reload);
        return () => window.removeEventListener("pageshow", reload);
    }, []);
    return (
        <Page>
            <Header
                tabs={[
                    ["Home", "/"],
                    ["Gallery", "/gallery"],
                    ["Workspace", "/dashboard"],
                ]}
            />
            {id ? <PublicProject id={id} /> : <Library />}
        </Page>
    );
}
