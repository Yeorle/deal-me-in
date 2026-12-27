import React, { useState } from 'react';
import { useSettings } from '../i18n/useSettings';
import Button from './Button';
import Modal from './Modal';

interface ConfirmationModalProps {
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    subtitle?: string;
    message: string;
    note?: string; // a second, less important paragraph
    // Must be ticked first: for what deletes data.
    checkboxLabel?: string;
    confirmButtonText: string;
    cancelButtonText?: string;
    // Something else to do instead, between the two buttons.
    alternativeText?: string;
    onAlternative?: () => void;
    isDestructive?: boolean;
    // Why the confirmed action failed. The dialog stays open to try again.
    error?: string | null;
}

// Render it only while it is open, so it always starts with an empty checkbox.
const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
    onClose,
    onConfirm,
    title,
    subtitle,
    message,
    note,
    checkboxLabel,
    confirmButtonText,
    cancelButtonText,
    alternativeText,
    onAlternative,
    isDestructive = false,
    error = null,
}) => {
    const { t } = useSettings();
    const [hasConfirmed, setHasConfirmed] = useState(false);

    return (
        <Modal
            title={title}
            subtitle={subtitle}
            onEscape={onClose}
            error={error}
            footer={
                <>
                    <Button variant="quiet" onClick={onClose}>
                        {cancelButtonText ?? t('common.cancel')}
                    </Button>
                    {alternativeText && <Button onClick={onAlternative}>{alternativeText}</Button>}
                    <Button
                        variant={isDestructive ? 'danger' : 'primary'}
                        onClick={onConfirm}
                        disabled={!!checkboxLabel && !hasConfirmed}
                    >
                        {confirmButtonText}
                    </Button>
                </>
            }
        >
            <p className="text-sm text-ink-soft">{message}</p>
            {note && <p className="mt-3 text-xs text-ink-muted">{note}</p>}
            {checkboxLabel && (
                <label className="mt-5 flex cursor-pointer select-none items-center gap-2 text-sm text-ink-soft">
                    <input
                        type="checkbox"
                        checked={hasConfirmed}
                        onChange={(e) => setHasConfirmed(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                    />
                    {checkboxLabel}
                </label>
            )}
        </Modal>
    );
};

export default ConfirmationModal;
