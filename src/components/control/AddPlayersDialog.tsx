import React, { useCallback, useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Field from '../../ui/Field';
import { inputClass } from '../../ui/inputClass';
import LoadError from '../../ui/LoadError';
import Modal from '../../ui/Modal';
import Notice from '../../ui/Notice';
import { playerIdsOf } from '../../utils/players';
import PlayerPicker from '../creator/PlayerPicker';

interface AddPlayersDialogProps {
    state: TournamentState;
    onClose: () => void;
}

// Late registration: someone arrives after the tournament was created.
const AddPlayersDialog: React.FC<AddPlayersDialogProps> = ({ state, onClose }) => {
    const { t, tn, formatMoney, formatNumber } = useSettings();
    const roster = useLoad(useCallback(() => window.api.getPlayers(), []));
    const { error, run } = useAction();
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [newName, setNewName] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const entered = playerIdsOf(state);
    const available = roster.status === 'ready' ? roster.data.filter((player) => !entered.has(player.id)) : [];
    const { lastLevel, isOpen } = state.lateEntry;

    const save = async (action: () => Promise<unknown>) => {
        setIsSaving(true);
        const isSaved = await run(action);
        setIsSaving(false);
        return isSaved;
    };
    const handleNewPlayer = (e: React.SubmitEvent) => {
        e.preventDefault();
        const name = newName.trim();
        if (!name || isSaving) return;
        void save(async () => {
            const id = await window.api.addPlayer({ name, nickname: '', email: '' });
            setSelectedIds((ids) => [...ids, id]);
            setNewName('');
            roster.reload();
        });
    };
    const handleEnter = async () => {
        if (await save(() => window.api.enterPlayers(selectedIds))) onClose();
    };

    return (
        <Modal
            title={t('lateEntry.title')}
            subtitle={t('lateEntry.subtitle', {
                fee: formatMoney(state.entryFee ?? 0, state.currency),
                chips: formatNumber(state.startingChips ?? 0),
            })}
            size="lg"
            onEscape={isSaving || selectedIds.length > 0 || newName ? undefined : onClose}
            error={error}
            footer={
                <>
                    <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                        {t('common.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleEnter} disabled={isSaving || selectedIds.length === 0}>
                        {selectedIds.length === 0
                            ? t('lateEntry.add')
                            : tn(selectedIds.length, 'lateEntry.addOne', 'lateEntry.addMany')}
                    </Button>
                </>
            }
        >
            <div className="space-y-6">
                {!isOpen && <Notice>{t('lateEntry.closed', { n: lastLevel ?? 0 })}</Notice>}
                {roster.status === 'failed' && <LoadError onRetry={roster.reload} />}
                {roster.status === 'ready' &&
                    (available.length > 0 ? (
                        <PlayerPicker players={available} selectedIds={selectedIds} onChange={setSelectedIds} />
                    ) : (
                        <p className="text-sm text-ink-muted">{t('lateEntry.everyoneIn')}</p>
                    ))}
                <form onSubmit={handleNewPlayer} className="flex max-w-md items-end gap-3">
                    <Field label={t('lateEntry.newPlayer')} className="flex-1">
                        {(id) => (
                            <input
                                id={id}
                                type="text"
                                className={inputClass}
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                            />
                        )}
                    </Field>
                    <Button type="submit" disabled={isSaving || !newName.trim()}>
                        {t('lateEntry.addToRoster')}
                    </Button>
                </form>
            </div>
        </Modal>
    );
};

export default AddPlayersDialog;
