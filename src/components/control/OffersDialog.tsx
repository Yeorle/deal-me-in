import React, { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import OffersFields from '../creator/OffersFields';
import { findOffersProblem, toOffers, type OffersForm } from '../creator/offersForm';

interface OffersDialogProps {
    state: TournamentState;
    onClose: () => void;
}

// Rebuys that were forgotten when the tournament was created, or a limit that moves. What was
// bought before keeps its price.
const OffersDialog: React.FC<OffersDialogProps> = ({ state, onClose }) => {
    const { t } = useSettings();
    const { error, run } = useAction();
    const [form, setForm] = useState<OffersForm>({
        lastEntryLevel: state.lateEntry.lastLevel,
        rebuy: state.rebuy,
        addOn: state.addOn,
    });
    const [isChanged, setIsChanged] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const problem = findOffersProblem(form);

    const handleSave = async () => {
        setIsSaving(true);
        const isSaved = await run(() => window.api.setOffers(toOffers(form)));
        setIsSaving(false);
        if (isSaved) onClose();
    };

    return (
        <Modal
            title={t('offers.title')}
            subtitle={state.purchases.length > 0 ? t('offers.keepPrice') : undefined}
            onEscape={isSaving || isChanged ? undefined : onClose}
            error={error}
            size="md"
            footer={
                <>
                    <span role="status" className="mr-auto text-xs text-ink-muted">
                        {problem && t(problem)}
                    </span>
                    <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                        {t('common.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleSave} disabled={isSaving || !!problem || !isChanged}>
                        {t('common.save')}
                    </Button>
                </>
            }
        >
            <OffersFields
                form={form}
                currency={state.currency}
                suggestion={{ price: state.entryFee ?? 0, chips: state.startingChips || null, lastLevel: null }}
                onChange={(patch) => {
                    setForm((previous) => ({ ...previous, ...patch }));
                    setIsChanged(true);
                }}
            />
        </Modal>
    );
};

export default OffersDialog;
