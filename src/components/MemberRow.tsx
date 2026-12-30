import { faPlus, faTrash, faXmark } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { ACCESS, tint, toggleModifier } from "@/lib/members";
import type { Access, Member, Modifier, Param } from "@/lib/uml";
import { ModifierPicker } from "./ModifierPicker";
import { TypeSelect } from "./TypeSelect";
import { Input } from "./ui/input";
import { NativeSelect } from "./ui/native-select";

const FIELD_MODS = ["static", "final", "transient", "volatile", "readonly", "const"];
const METHOD_MODS = ["static", "final", "synchronized", "native", "strictfp", "async", "override", "virtual", "inline"];
const PARAM_MODS = ["final", "const", "ref", "out", "optional", "vararg"];

function toggle({ mods = [], ...param }: Param, mod: Modifier, on: boolean): Param {
    const next = on ? [...mods, mod] : mods.filter((m) => m !== mod);
    return next.length ? { ...param, mods: next } : param;
}

// a popup looks for this attribute as it opens, and React leaves it out
const focusInPopup = (input: HTMLInputElement | null) => input?.setAttribute("autofocus", "");

type Props = {
    member: Member;
    word: "Field" | "Method";
    modifiers: Modifier[]; // the ones that always have a switch
    classes: string[];
    isNew: boolean; // starts with the cursor in the name
    onChange: (member: Member) => void;
    onRemove: () => void;
};

const iconButton = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring";

export function MemberRow({ member, word, modifiers, classes, isNew, onChange, onRemove }: Props) {
    const { access, name, type = "", mods = [], params } = member;
    const setParam = (i: number, param: Param) => onChange({ ...member, params: params!.map((p, at) => (at === i ? param : p)) });
    const label = name || `new ${word.toLowerCase()}`;

    return (
        <div className="grid gap-2 rounded-md border p-2">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,11rem)_2rem]">
                <NativeSelect aria-label={`${word} visibility`} value={access} className="h-8 font-medium" style={tint(ACCESS[access].color)}
                    onChange={(e) => onChange({ ...member, access: e.target.value as Access })}>
                    {(Object.keys(ACCESS) as Access[]).map((a) => <option key={a} value={a}>{ACCESS[a].symbol} {a}</option>)}
                </NativeSelect>
                <Input aria-label={`${word} name`} value={name} placeholder="name" autoFocus={isNew} ref={isNew ? focusInPopup : undefined} spellCheck={false} className="h-8 max-sm:order-first max-sm:col-span-3 font-mono text-[13px]"
                    onChange={(e) => onChange({ ...member, name: e.target.value })} />
                <TypeSelect label={params ? "Returns" : "Field type"} value={type} classes={classes} extra={params && ["void"]}
                    onChange={(t) => onChange({ ...member, type: t })} />
                <button type="button" aria-label={`Remove ${label}`} title="Remove" onClick={onRemove} className={iconButton}>
                    <FontAwesomeIcon icon={faTrash} />
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <ModifierPicker label={`Add a modifier to ${label}`} mods={mods} shown={modifiers} more={params ? METHOD_MODS : FIELD_MODS}
                    onChange={(mod, on) => onChange(toggleModifier(member, mod, on))} />
            </div>

            {params && (
                <div className="grid gap-2 border-t pt-2">
                    {params.map((p, i) => (
                        <div key={i} role="group" aria-label={`Parameter ${i + 1}`} className="grid gap-1 rounded-md bg-muted/60 p-1.5">
                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-2">
                                <Input aria-label="Parameter name" value={p.name} placeholder="name" autoFocus={!p.name} spellCheck={false} className="h-8 bg-background font-mono text-[13px]"
                                    onChange={(e) => setParam(i, { ...p, name: e.target.value })} />
                                <TypeSelect label="Parameter type" value={p.type} classes={classes} onChange={(t) => setParam(i, { ...p, type: t })} />
                                <button type="button" aria-label={`Remove parameter ${p.name || i + 1}`} title="Remove" className={iconButton}
                                    onClick={() => onChange({ ...member, params: params.filter((_, at) => at !== i) })}>
                                    <FontAwesomeIcon icon={faXmark} />
                                </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <ModifierPicker label={`Add a modifier to parameter ${p.name || i + 1}`} mods={p.mods ?? []} more={PARAM_MODS}
                                    onChange={(mod, on) => setParam(i, toggle(p, mod, on))} />
                            </div>
                        </div>
                    ))}
                    <button type="button" onClick={() => onChange({ ...member, params: [...params, { name: "", type: "String" }] })}
                        className="flex items-center gap-1.5 justify-self-start rounded-md px-2 py-1 text-sm font-medium text-teal-700 outline-none hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-ring">
                        <FontAwesomeIcon icon={faPlus} /> Parameter
                    </button>
                </div>
            )}
        </div>
    );
}
