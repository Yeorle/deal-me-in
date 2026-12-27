import React, { useId, useLayoutEffect, useRef } from 'react';
import ErrorBanner from './ErrorBanner';

const WIDTHS = { sm: 'max-w-sm', md: 'max-w-2xl', lg: 'max-w-4xl' };

interface ModalProps {
    title: string;
    subtitle?: string;
    // What Escape does. Leave it out while the dialog must stay: during a save, or when
    // something was entered that one key should not throw away.
    onEscape?: () => void;
    // Shown above the buttons, where it is seen however far the content is scrolled.
    error?: string | null;
    size?: keyof typeof WIDTHS;
    footer: React.ReactNode;
    children: React.ReactNode;
}

// Every dialog of the app. Render it only while it is open. On a phone it is a sheet at the
// bottom, where the thumb is.
//
// The browser's own modal dialog keeps the keyboard inside and everything behind it out of
// reach, and gives the focus back afterwards. An element with data-autofocus gets the focus
// first; otherwise the dialog itself does, so a key pressed too often confirms nothing.
const Modal: React.FC<ModalProps> = ({ title, subtitle, onEscape, error = null, size = 'sm', footer, children }) => {
    const titleId = useId();
    const ref = useRef<HTMLDialogElement>(null);

    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus();
        return () => dialog.close();
    }, []);

    // Escape. The dialog on top gets it, wherever the focus is. The browser insists on
    // closing at a second Escape in a row, so also handle that.
    const handleCancel = (e: React.SyntheticEvent) => {
        if (e.target !== e.currentTarget) return; // from a file field inside
        e.preventDefault();
        onEscape?.();
    };
    const handleNativeClose = () => {
        if (ref.current?.open !== false) return;
        if (onEscape) onEscape();
        else ref.current.showModal();
    };

    return (
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            tabIndex={-1}
            closedby={onEscape ? 'closerequest' : 'none'}
            onCancel={handleCancel}
            onClose={handleNativeClose}
            className={`m-auto w-[calc(100%-2rem)] ${WIDTHS[size]} max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-[22px] max-sm:pb-[env(safe-area-inset-bottom)] overflow-hidden rounded-xl bg-surface p-0 text-left text-ink shadow-panel outline-none backdrop:bg-ink/50`}
        >
            <div className="flex max-h-[90dvh] flex-col">
                <div className="px-6 pt-5 pb-4">
                    <h2 id={titleId} className="text-lg font-bold tracking-tight">
                        {title}
                    </h2>
                    {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
                {error && (
                    <div className="px-6 pt-2">
                        <ErrorBanner message={error} />
                    </div>
                )}
                <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>
            </div>
        </dialog>
    );
};

export default Modal;
