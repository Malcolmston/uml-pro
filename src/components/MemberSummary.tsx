import { faChevronRight } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { memberText } from "@/lib/members";
import type { Member } from "@/lib/uml";

// one line for a field or method on a phone; it opens the controls
export const MemberSummary = ({ member, word, onOpen }: { member: Member; word: string; onOpen: () => void }) => (
    <button type="button" onClick={onOpen} aria-label={`Edit ${member.name || `new ${word.toLowerCase()}`}`}
        className="flex w-full items-center justify-between gap-2 rounded-md border p-2.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0 break-words font-mono text-[13px]">{member.name ? memberText(member) : <span className="text-destructive">Needs a name</span>}</span>
        <FontAwesomeIcon icon={faChevronRight} className="text-xs text-muted-foreground" />
    </button>
);
