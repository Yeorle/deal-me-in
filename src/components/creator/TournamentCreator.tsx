import React, { useState } from 'react';
import type { PlayerRecord, Structure } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import Field from '../../ui/Field';
import { inputClass } from '../../ui/inputClass';
import LoadError from '../../ui/LoadError';
import Modal from '../../ui/Modal';
import MoneyInput from '../../ui/MoneyInput';
import NumberInput from '../../ui/NumberInput';
import Toggle from '../../ui/Toggle';
import PlayerPicker from './PlayerPicker';
import PrizeFields from './PrizeFields';
import {
    amountOf,
    countSeats,
    countTables,
    findProblem,
    isTableCountValid,
    isTableSizeValid,
    newForm,
    toConfig,
    type TournamentForm,
} from './tournamentForm';

const loadChoices = async () => {
    const [structures, players] = await Promise.all([window.api.getStructures(), window.api.getPlayers()]);
    return { structures, players };
};

interface TournamentCreatorProps {
    // The tournament that is loaded now, if any: it will have to wait.
    currentName?: string;
    onClose: () => void;
}

const TournamentCreator: React.FC<TournamentCreatorProps> = ({ currentName, onClose }) => {
    const { t } = useSettings();
    const choices = useLoad(loadChoices);

    if (choices.status === 'loading') return null;
    if (choices.status === 'failed') {
        return (
            <Modal
                title={t('creator.title')}
                onClose={onClose}
                footer={<Button onClick={onClose}>{t('common.close')}</Button>}
            >
                <LoadError onRetry={choices.reload} />
            </Modal>
        );
    }
    return <CreatorForm {...choices.data} currentName={currentName} onClose={onClose} />;
};

interface CreatorFormProps extends TournamentCreatorProps {
    structures: Structure[];
    players: PlayerRecord[];
}

type Option = 'autoBalance' | 'autoMerge' | 'shuffleFinalTable';

const OPTIONS: { key: Option; label: TranslationKey; description: TranslationKey }[] = [
    { key: 'autoBalance', label: 'creator.autoBalance', description: 'creator.autoBalanceDesc' },
    { key: 'autoMerge', label: 'creator.autoMerge', description: 'creator.autoMergeDesc' },
    { key: 'shuffleFinalTable', label: 'creator.shuffleFinalTable', description: 'creator.shuffleFinalTableDesc' },
];

const CreatorForm: React.FC<CreatorFormProps> = ({ structures, players, currentName, onClose }) => {
    const { t, formatCurrency } = useSettings();
    const [form, setForm] = useState<TournamentForm>(() =>
        newForm(
            structures.map((s) => s.id),
            players.map((p) => p.id),
        ),
    );
    const { error, run } = useAction('creator.createFailed');
    const [isSaving, setIsSaving] = useState(false);

    const change = (patch: Partial<TournamentForm>) => setForm((previous) => ({ ...previous, ...patch }));
    const problem = findProblem(form);
    const seats = countSeats(form);
    const selected = form.playerIds.length;

    const handleCreate = async () => {
        setIsSaving(true);
        const isCreated = await run(() => window.api.createTournament(toConfig(form)));
        setIsSaving(false);
        if (isCreated) onClose();
    };

    return (
        <Modal
            title={t('creator.title')}
            subtitle={currentName && t('creator.currentWaits', { name: currentName })}
            size="md"
            onClose={isSaving ? undefined : onClose}
            footer={
                <>
                    {/* Why the button is disabled. */}
                    <span role="status" className="mr-auto text-xs text-ink-muted">
                        {problem && t(problem)}
                    </span>
                    <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                        {t('common.close')}
                    </Button>
                    <Button variant="primary" onClick={handleCreate} disabled={isSaving || !!problem}>
                        {t(isSaving ? 'creator.creating' : 'creator.create')}
                    </Button>
                </>
            }
        >
            <ErrorBanner message={error} />
            <div className="space-y-6">
                <Field label={t('creator.tournamentName')} required>
                    {(id) => (
                        <input
                            id={id}
                            data-autofocus
                            type="text"
                            className={inputClass}
                            placeholder={t('creator.tournamentNamePlaceholder')}
                            value={form.name}
                            onChange={(e) => change({ name: e.target.value })}
                        />
                    )}
                </Field>

                <Field label={t('creator.structure')}>
                    {(id) => (
                        <select
                            id={id}
                            className={inputClass}
                            value={form.structureId ?? ''}
                            onChange={(e) => change({ structureId: Number(e.target.value) })}
                        >
                            {structures.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>

                <div className="grid grid-cols-2 gap-4">
                    <Field label={t('creator.numTables')}>
                        {(id) => (
                            <NumberInput
                                id={id}
                                min={1}
                                aria-invalid={!isTableCountValid(form)}
                                value={countTables(form)}
                                onChange={(tableCount) => change({ tableCount })}
                            />
                        )}
                    </Field>
                    <Field label={t('creator.maxPlayersPerTable')}>
                        {(id) => (
                            <NumberInput
                                id={id}
                                min={2}
                                max={10}
                                aria-invalid={!isTableSizeValid(form)}
                                value={form.playersPerTable}
                                onChange={(playersPerTable) => change({ playersPerTable })}
                            />
                        )}
                    </Field>
                </div>

                <dl className="grid grid-cols-[1fr_auto] gap-1 rounded border border-line bg-surface-raised p-4 text-sm">
                    <dt className="text-ink-muted">{t('creator.totalCapacity')}</dt>
                    <dd className="text-right font-medium tabular">
                        {t(seats === 1 ? 'creator.seat' : 'creator.seats', { n: seats })}
                    </dd>
                    <dt className="text-ink-muted">{t('creator.selectedPlayers')}</dt>
                    <dd className={`text-right font-medium tabular ${selected > seats ? 'text-danger' : ''}`}>
                        {t(selected === 1 ? 'creator.player' : 'creator.players', { n: selected })}
                    </dd>
                </dl>

                <div className="divide-y divide-line rounded border border-line bg-surface-raised">
                    {OPTIONS.map(({ key, label, description }) => (
                        <div key={key} className="flex items-center justify-between gap-4 p-4">
                            <div>
                                <div className="text-sm font-medium">{t(label)}</div>
                                <div className="mt-0.5 text-xs text-ink-muted">{t(description)}</div>
                            </div>
                            <Toggle
                                label={t(label)}
                                checked={form[key]}
                                onChange={(value) => change({ [key]: value })}
                            />
                        </div>
                    ))}
                </div>

                <Field
                    label={t('creator.entryFee')}
                    aside={
                        <span className="text-xs text-ink-muted tabular">
                            {t('creator.buyInsTotal')}: {formatCurrency(selected * amountOf(form.entryFee))}
                        </span>
                    }
                >
                    {(id) => <MoneyInput id={id} value={form.entryFee} onChange={(entryFee) => change({ entryFee })} />}
                </Field>

                <PrizeFields prizes={form.prizes} onChange={(prizes) => change({ prizes })} />
                <PlayerPicker
                    players={players}
                    selectedIds={form.playerIds}
                    onChange={(playerIds) => change({ playerIds })}
                />
            </div>
        </Modal>
    );
};

export default TournamentCreator;
