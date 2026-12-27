import React, { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import PrizeFields from '../creator/PrizeFields';
import { toPrizeRows, toPrizes } from '../creator/tournamentForm';
import PrizeTotals from './PrizeTotals';

interface PrizesDialogProps {
    state: TournamentState;
    onClose: () => void;
}

// The prizes can change until the end: what the players pay does, too.
const PrizesDialog: React.FC<PrizesDialogProps> = ({ state, onClose }) => {
    const { t } = useSettings();
    const { error, run } = useAction();
    const [rows, setRows] = useState(() => toPrizeRows(state.prizes));
    const [isChanged, setIsChanged] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const isInvalid = rows.some((row) => Number.isNaN(row.amount));

    const handleSave = async () => {
        setIsSaving(true);
        const isSaved = await run(() => window.api.setPrizes(toPrizes(rows)));
        setIsSaving(false);
        if (isSaved) onClose();
    };

    return (
        <Modal
            title={t('prizes.change')}
            onEscape={isSaving || isChanged ? undefined : onClose}
            error={error}
            size="md"
            footer={
                <>
                    <span role="status" className="mr-auto text-xs text-ink-muted">
                        {isInvalid && t('creator.invalidAmount')}
                    </span>
                    <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                        {t('common.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleSave} disabled={isSaving || isInvalid || !isChanged}>
                        {t('common.save')}
                    </Button>
                </>
            }
        >
            <div className="grid grid-cols-2 items-start gap-6">
                <PrizeFields
                    prizes={rows}
                    currency={state.currency}
                    onChange={(next) => {
                        setRows(next);
                        setIsChanged(true);
                    }}
                />
                {/* Stays in view beside a long list of prizes. */}
                <div className="sticky top-0">
                    <PrizeTotals state={state} prizes={toPrizes(rows)} />
                </div>
            </div>
        </Modal>
    );
};

export default PrizesDialog;
