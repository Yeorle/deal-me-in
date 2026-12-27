import React, { useRef, useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useFocusRescue } from '../../hooks/useFocusRescue';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';

type LastAction = NonNullable<TournamentState['undo']>;

const MESSAGES: Partial<Record<LastAction['action'], TranslationKey>> = {
    nextLevel: 'undo.clockMessage',
    previousLevel: 'undo.clockMessage',
    setTime: 'undo.clockMessage',
    enter: 'undo.enterMessage',
    removePurchase: 'undo.removePurchaseMessage',
    prizes: 'undo.prizesMessage',
    offers: 'undo.offersMessage',
    rebuy: 'undo.buyMessage',
    addOn: 'undo.buyMessage',
};

// Takes back the last thing the operator did. It asks first, because undoing cannot be undone.
interface UndoButtonProps {
    lastAction: TournamentState['undo'];
    isWide?: boolean; // there is always room to say what it undoes
}

const UndoButton: React.FC<UndoButtonProps> = ({ lastAction, isWide = false }) => {
    const { t, tn } = useSettings();
    const { error, run, clearError } = useAction();
    // The action the dialog is about. It stays the same whatever happens meanwhile.
    const [toUndo, setToUndo] = useState<LastAction | null>(null);
    const place = useRef<HTMLDivElement>(null);
    const rescueFocus = useFocusRescue(place);

    const describe = ({ action, playerNames }: LastAction) =>
        t(`undo.${action}`, {
            name: playerNames.length > 1 ? tn(playerNames.length, 'creator.player', 'creator.players') : playerNames[0],
        });
    const close = () => {
        setToUndo(null);
        clearError();
    };
    const undo = async ({ id }: LastAction) => {
        if (!(await run(() => window.api.undo(id)))) return;
        close();
        rescueFocus(); // with nothing left to undo, the button is disabled
    };

    return (
        <div ref={place} tabIndex={-1} className="flex min-w-0 [outline-style:none]">
            <Button
                variant="quiet"
                className={`flex min-w-0 items-center gap-2 ${isWide ? '-ml-3' : 'max-w-72'}`}
                disabled={!lastAction}
                aria-label={lastAction && t('undo.what', { action: describe(lastAction) })}
                title={lastAction && t('undo.what', { action: describe(lastAction) })}
                onClick={() => lastAction && setToUndo(lastAction)}
            >
                <svg
                    aria-hidden
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0"
                >
                    <path d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5H10a3.75 3.75 0 0 1 0 7.5H6" />
                </svg>
                {/* A small window has no room for what it undoes. The dialog says it as well. */}
                <span className={isWide ? 'hidden' : 'min-[1260px]:hidden'}>{t('undo.button')}</span>
                <span className={`truncate ${isWide ? '' : 'max-[1259px]:hidden'}`}>
                    {lastAction ? t('undo.what', { action: describe(lastAction) }) : t('undo.button')}
                </span>
            </Button>
            {toUndo && (
                <ConfirmationModal
                    onClose={close}
                    onConfirm={() => undo(toUndo)}
                    error={error}
                    title={t('undo.title')}
                    subtitle={describe(toUndo)}
                    message={t(MESSAGES[toUndo.action] ?? 'undo.playersMessage')}
                    confirmButtonText={t('undo.confirm')}
                    cancelButtonText={t('undo.keep')}
                />
            )}
        </div>
    );
};

export default UndoButton;
