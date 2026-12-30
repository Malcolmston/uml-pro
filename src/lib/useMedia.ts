import { useSyncExternalStore } from "react";

export const PHONE = "(max-width: 639px)";

export const useMedia = (query: string) => useSyncExternalStore(
    (notify) => {
        const media = matchMedia(query);
        media.addEventListener("change", notify);
        return () => media.removeEventListener("change", notify);
    },
    () => matchMedia(query).matches,
);
