import { useLayoutEffect, useRef, type ReactNode } from "react";

const WIDTH = { small: "w-[min(94vw,520px)]", medium: "w-[min(94vw,680px)]", wide: "w-[min(94vw,960px)]" };

type Props = { title: string; size?: keyof typeof WIDTH; onClose: () => void; children: ReactNode };

export function Dialog({ title, size = "small", onClose, children }: Props) {
    const ref = useRef<HTMLDialogElement>(null);

    // a layout effect closes it while it is still on the page, which gives the focus back
    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    return (
        <dialog ref={ref} aria-label={title}
            onCancel={(e) => {
                e.preventDefault();
                e.stopPropagation(); // a popup inside this one closes on its own
                onClose();
            }}
            className={`m-auto max-h-[90vh] ${WIDTH[size]} rounded-lg border bg-background p-5 text-foreground shadow-xl backdrop:bg-black/30`}>
            <h2 className="mb-4 text-lg font-semibold">{title}</h2>
            {children}
        </dialog>
    );
}
