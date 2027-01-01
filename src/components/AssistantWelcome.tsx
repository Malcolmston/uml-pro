import type { ChatSummary } from "@/assistant/history";
import {
    faClockRotateLeft,
    faCalendarDays,
    faCartShopping,
    faComments,
} from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { QUICK_ACTIONS } from "@/assistant/actions";

const examples = [
    {
        label: "Online store",
        icon: faCartShopping,
        color: "#6947d8",
        prompt: "Build an online store diagram with products, inventory, customers, carts, orders, payments and shipping. Include fields, operations and labeled relationships.",
    },
    {
        label: "Booking system",
        icon: faCalendarDays,
        color: "#147a85",
        prompt: "Build a complete booking system with customers, resources, schedules, available time slots, reservations, cancellation and payment. Include fields, methods and relationships.",
    },
    {
        label: "Team chat",
        icon: faComments,
        color: "#c66130",
        prompt: "Model a team chat app with workspaces, channels, membership, messages, replies, notifications and reactions. Include fields, methods and relationships.",
    },
];

function DiagramMark() {
    return (
        <svg aria-hidden viewBox="0 0 224 82" width="224" height="82" className="mx-auto max-w-full">
            <path
                stroke="#a198e6"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                fill="none"
                d="M50 49 H69 Q75 49 75 43 V31 Q75 25 82 25 H90 M134 25 H142 Q149 25 149 31 V43 Q149 49 155 49 H174"
            />
            {["#257f98", "#6952df", "#d57743"].map((color, i) => (
                <g key={color} transform={`translate(${i * 62 + 27} ${i === 1 ? 6 : 30})`}>
                    <rect y="4" width="46" height="39" rx="7" fill={color} opacity=".1" />
                    <rect width="46" height="39" rx="7" fill="white" stroke={color} strokeWidth="1.3" />
                    <path d="M1 15 H45" stroke={color} opacity=".4" />
                    <circle cx="8" cy="8" r="2.5" fill={color} />
                    <path d="M15 8 H34" stroke={color} strokeWidth="3" strokeLinecap="round" />
                    <path
                        d="M8 23 H35 M8 30 H25"
                        stroke={color}
                        opacity=".45"
                        strokeWidth="2.7"
                        strokeLinecap="round"
                    />
                </g>
            ))}
            <path d="M112 51 Q112 61 123 62 Q112 63 112 74 Q111 63 101 62 Q111 61 112 51" fill="#7659ef" />
        </svg>
    );
}

export function AssistantWelcome({
    hasClasses,
    recent,
    onRecent,
    opening,
    send,
    disabled,
}: {
    hasClasses: boolean;
    recent?: ChatSummary;
    onRecent: (id: string) => void;
    opening: boolean;
    send: (text: string, label?: string) => void;
    disabled: boolean;
}) {
    const actions = hasClasses ? QUICK_ACTIONS : examples;
    return (
        <div className="assistant-welcome my-auto mx-auto grid w-full max-w-md shrink-0 gap-4 py-1">
            <div className="text-center">
                {!recent && <DiagramMark />}
                <h3 className="mt-2 text-[22px] leading-7 font-semibold tracking-tight">
                    {hasClasses ? "What should we change?" : "What should we build?"}
                </h3>
                <p className="mx-auto mt-1 max-w-[320px] text-sm leading-5 text-slate-600">
                    {hasClasses
                        ? "Describe an edit, ask a question or mention a class with @."
                        : "Describe a system or try an example. You can preview the diagram before applying it."}
                </p>
            </div>
            {recent && (
                <button
                    type="button"
                    data-action="open chat"
                    disabled={opening}
                    onClick={() => onRecent(recent.id)}
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 text-left text-sm hover:border-violet-400"
                >
                    <FontAwesomeIcon className="text-violet-700" icon={faClockRotateLeft} />
                    <span className="min-w-0">
                        <strong className="text-xs font-medium text-violet-800">
                            {opening ? "Opening…" : "Continue last chat"}
                        </strong>
                        <span className="block truncate">{recent.title}</span>
                    </span>
                </button>
            )}
            <div
                role="group"
                aria-label={hasClasses ? "Quick actions" : "Example diagrams"}
                className={`grid gap-2 ${hasClasses ? "grid-cols-2" : ""}`}
            >
                {actions.map((a) => (
                    <button
                        key={a.label}
                        type="button"
                        disabled={disabled}
                        data-action={hasClasses ? "quick action" : "example"}
                        title={a.prompt}
                        onClick={() => send(a.prompt, hasClasses ? a.label : "Build a diagram · " + a.label)}
                        className="group flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 text-left text-[13px] font-medium shadow-xs transition-colors hover:border-violet-300 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
                    >
                        <span
                            className="grid size-7 shrink-0 place-items-center rounded-lg"
                            style={{ color: a.color, background: a.color + "12" }}
                        >
                            <FontAwesomeIcon icon={a.icon} />
                        </span>
                        {a.label}
                        {!hasClasses && (
                            <span
                                aria-hidden
                                className="ml-auto mr-2 text-base text-slate-400 group-hover:text-violet-600"
                            >
                                ↗
                            </span>
                        )}
                    </button>
                ))}
            </div>
            <p className="text-center text-xs leading-4 text-slate-500">
                Chats are saved privately. Right-click to hide elements from AI. Changing access starts a new chat.
            </p>
        </div>
    );
}
