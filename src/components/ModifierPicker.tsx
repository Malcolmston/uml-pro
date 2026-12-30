import { useState } from "react";
import { isModifier, modifierColor } from "@/lib/members";
import type { Modifier } from "@/lib/uml";
import { Input } from "./ui/input";
import { NativeSelect } from "./ui/native-select";
import { Switch } from "./ui/switch";

const OTHER = "other modifier";

// "shown" always have a switch, "more" are in the list, and any other word can be typed
type Props = { label: string; mods: Modifier[]; shown?: Modifier[]; more: Modifier[]; onChange: (mod: Modifier, on: boolean) => void };

export function ModifierPicker({ label, mods, shown = [], more, onChange }: Props) {
    const [text, setText] = useState<string>();
    const switches = [...new Set([...shown, ...mods])];
    const add = () => {
        const mod = text?.trim() ?? "";
        if (isModifier(mod)) onChange(mod, true);
        setText(undefined);
    };

    return (
        <>
            {switches.map((mod) => (
                <div key={mod}><Switch label={mod} color={modifierColor(mod)} checked={mods.includes(mod)} onChange={(on) => onChange(mod, on)} /></div>
            ))}
            {text === undefined ? (
                <NativeSelect aria-label={label} value="" className="h-7 w-auto border-dashed text-xs text-muted-foreground"
                    onChange={(e) => (e.target.value === OTHER ? setText("") : onChange(e.target.value, true))}>
                    <option value="" disabled>Add modifier</option>
                    {more.filter((m) => !switches.includes(m)).map((m) => <option key={m}>{m}</option>)}
                    <option value={OTHER}>Other modifier</option>
                </NativeSelect>
            ) : (
                <Input aria-label={label} value={text} autoFocus placeholder="one word" maxLength={30} spellCheck={false} autoCapitalize="none" className="h-7 w-28 font-mono text-xs"
                    onChange={(e) => setText(e.target.value)} onBlur={add}
                    onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault(); // or the whole class would be saved
                        add();
                    }} />
            )}
        </>
    );
}
