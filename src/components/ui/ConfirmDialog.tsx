import { useEffect, useRef, useId } from 'react';

interface ConfirmDialogProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    variant?: 'default' | 'danger';
}

export function ConfirmDialog({
    isOpen,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    onConfirm,
    onCancel,
    variant = 'default',
}: ConfirmDialogProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useEffect(() => {
        const node = ref.current;
        if (!isOpen || !node) return;
        if (node.showModal) node.showModal();
        else node.setAttribute('open', '');
        return () => node.close?.();
    }, [isOpen]);

    if (!isOpen) return null;
    return (
        <dialog ref={ref} aria-labelledby={titleId} onCancel={onCancel}
            className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-midnight-blue border border-white/15 p-5 text-white backdrop:bg-black/80">
            <h2 id={titleId} className="text-xl font-bold">{title}</h2>
            <p className="my-4 text-slate-200">{message}</p>
            <div className="flex flex-col-reverse sm:flex-row gap-3">
                <button onClick={onCancel} className="flex-1 rounded-xl min-h-12 px-4 py-2 bg-white/10 hover:bg-white/20">{cancelLabel}</button>
                <button onClick={onConfirm} className={'flex-1 rounded-xl min-h-12 px-4 py-2 font-semibold ' +
                    (variant === 'danger' ? 'bg-red-700 hover:bg-red-800' : 'bg-indigo-700 hover:bg-indigo-800')}>{confirmLabel}</button>
            </div>
        </dialog>
    );
}
