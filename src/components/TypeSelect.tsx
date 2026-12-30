import { faXmark } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { tint, typeColor } from "@/lib/members";
import { Input } from "./ui/input";
import { NativeSelect } from "./ui/native-select";

const BASIC = ["String", "int", "long", "double", "boolean", "UUID", "Instant", "BigDecimal", "Object"];
const OTHER = "other type";

// "classes" are the ones in the diagram; "extra" goes first, such as void for methods
type Props = { label: string; value: string; classes: string[]; extra?: string[]; onChange: (type: string) => void };

export function TypeSelect({ label, value, classes, extra = [], onChange }: Props) {
    const [typing, setTyping] = useState(false);
    const basic = [...extra, ...BASIC];
    const lists = [...classes, "String"].map((c) => `List<${c}>`);
    const isListed = [...basic, ...classes, ...lists].includes(value);
    const options = (types: string[]) => types.map((t) => <option key={t}>{t}</option>);

    if (typing) {
        return (
            <span className="relative block">
                <Input aria-label={label} value={value} autoFocus style={tint(typeColor(value))} placeholder="Map<String, Order>" className="h-8 pr-8 font-mono text-[13px]"
                    onChange={(e) => onChange(e.target.value)} />
                <button type="button" aria-label="Choose from the list" title="Choose from the list"
                    onClick={() => { setTyping(false); if (!value.trim()) onChange(basic[0]!); }}
                    className="absolute inset-y-0 right-0 w-8 text-muted-foreground hover:text-foreground">
                    <FontAwesomeIcon icon={faXmark} />
                </button>
            </span>
        );
    }
    return (
        <NativeSelect aria-label={label} value={value} style={tint(typeColor(value))} className="h-8 font-medium" onChange={(e) => (e.target.value === OTHER ? setTyping(true) : onChange(e.target.value))}>
            {!isListed && <option value={value}>{value || "No type"}</option>}
            <optgroup label="Basic">{options(basic)}</optgroup>
            {classes.length > 0 && <optgroup label="Your classes">{options(classes)}</optgroup>}
            <optgroup label="Lists">{options(lists)}</optgroup>
            <option value={OTHER}>Other type</option>
        </NativeSelect>
    );
}
