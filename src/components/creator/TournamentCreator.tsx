import React, { useState } from 'react';
import type { PlayerRecord, Structure } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Field from '../../ui/Field';
import { inputClass } from '../../ui/inputClass';
import LoadError from '../../ui/LoadError';
import Modal from '../../ui/Modal';
import MoneyInput from '../../ui/MoneyInput';
import NumberInput from '../../ui/NumberInput';
import SectionTitle from '../../ui/SectionTitle';
import Toggle from '../../ui/Toggle';
import PlayerPicker from './PlayerPicker';
import PrizeFields from './PrizeFields';
import Totals from './Totals';
import {
    amountOf,
    countSeats,
    countTables,
    findProblem,
    isLastLevelValid,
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
                onEscape={onClose}
                footer={<Button onClick={onClose}>{t('common.cancel')}</Button>}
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
    const { t, tn, formatMoney } = useSettings();
    const [form, setForm] = useState<TournamentForm>(() =>
        newForm(
            structures.map((s) => s.id),
            players.map((p) => p.id),
        ),
    );
    const { error, run } = useAction('creator.createFailed');
    const [isSaving, setIsSaving] = useState(false);
    const [isChanged, setIsChanged] = useState(false);

    const change = (patch: Partial<TournamentForm>) => {
        setForm((previous) => ({ ...previous, ...patch }));
        setIsChanged(true);
    };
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
            size="lg"
            onEscape={isSaving || isChanged ? undefined : onClose}
            error={error}
            footer={
                <>
                    {/* Why the button is disabled. */}
                    <span role="status" className="mr-auto text-xs text-ink-muted">
                        {problem && t(problem)}
                    </span>
                    <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                        {t('common.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleCreate} disabled={isSaving || !!problem}>
                        {t(isSaving ? 'creator.creating' : 'creator.create')}
                    </Button>
                </>
            }
        >
            <div className="space-y-8">
                <div className="grid grid-cols-2 gap-6">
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
                </div>

                <PlayerPicker
                    players={players}
                    selectedIds={form.playerIds}
                    onChange={(playerIds) => change({ playerIds })}
                />

                <section>
                    <SectionTitle>{t('creator.tables')}</SectionTitle>
                    <div className="grid grid-cols-2 gap-6">
                        <div>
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
                            <Totals
                                rows={[
                                    {
                                        label: t('creator.totalCapacity'),
                                        value: tn(seats, 'creator.seat', 'creator.seats'),
                                    },
                                    {
                                        label: t('creator.selectedPlayers'),
                                        value: tn(selected, 'creator.player', 'creator.players'),
                                        isTooHigh: selected > seats,
                                    },
                                ]}
                            />
                        </div>
                        <div className="divide-y divide-line">
                            {OPTIONS.map(({ key, label, description }) => (
                                <div
                                    key={key}
                                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                                >
                                    <div>
                                        <div className="text-sm font-semibold">{t(label)}</div>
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
                    </div>
                </section>

                <section>
                    <SectionTitle>{t('creator.money')}</SectionTitle>
                    <div className="grid grid-cols-2 items-start gap-6">
                        {/* Stays in view beside a long list of prizes. */}
                        <div className="sticky top-0">
                            <Field label={t('creator.entryFee')}>
                                {(id) => (
                                    <MoneyInput
                                        id={id}
                                        value={form.entryFee}
                                        onChange={(entryFee) => change({ entryFee })}
                                    />
                                )}
                            </Field>
                            <Totals
                                rows={[
                                    {
                                        label: t('creator.buyInsTotal'),
                                        value: formatMoney(selected * amountOf(form.entryFee)),
                                    },
                                    {
                                        label: t('creator.prizesTotal'),
                                        value: formatMoney(
                                            form.prizes.reduce((sum, prize) => sum + amountOf(prize.amount), 0),
                                        ),
                                    },
                                ]}
                            />
                        </div>
                        <PrizeFields prizes={form.prizes} onChange={(prizes) => change({ prizes })} />
                    </div>
                </section>

                <section>
                    <SectionTitle>{t('lateEntry.name')}</SectionTitle>
                    <div className="grid grid-cols-2 items-end gap-6">
                        <Field label={t('lateEntry.untilLevel')}>
                            {(id) => (
                                <NumberInput
                                    id={id}
                                    min={1}
                                    placeholder={t('lateEntry.noLimit')}
                                    aria-invalid={!isLastLevelValid(form.lastEntryLevel)}
                                    value={form.lastEntryLevel}
                                    onChange={(lastEntryLevel) => change({ lastEntryLevel })}
                                />
                            )}
                        </Field>
                        <p className="pb-2 text-xs text-ink-muted">{t('lateEntry.untilLevelHint')}</p>
                    </div>
                </section>
            </div>
        </Modal>
    );
};

export default TournamentCreator;
