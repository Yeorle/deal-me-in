import React, { useEffect, useState } from 'react';
import type { StandingRow, TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Avatar from '../../ui/Avatar';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import Earnings from '../../ui/Earnings';
import Modal from '../../ui/Modal';
import SectionTitle from '../../ui/SectionTitle';
import Table from '../../ui/Table';
import { placeLabel } from '../../utils/place';

interface Standings {
    // Both best place first. The operator can change either order.
    survivors: StandingRow[];
    eliminated: StandingRow[];
    state: TournamentState;
}

async function loadStandings(): Promise<Standings> {
    const [rows, state] = await Promise.all([window.api.getStandings(), window.api.getTournamentState()]);
    const sorted = rows.toSorted((a, b) => a.place - b.place);
    return {
        survivors: sorted.filter((row) => row.isSurvivor),
        eliminated: sorted.filter((row) => !row.isSurvivor),
        state,
    };
}

function swap<T>(items: T[], i: number, j: number): T[] {
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
}

// Render it only while it is open: it loads the standings when it appears.
const FinalizeStandingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { t } = useSettings();
    const { error, run } = useAction('finalize.saveFailed');
    // Without the standings nothing can be saved: nobody would have confirmed the order.
    const [standings, setStandings] = useState<Standings | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [isReordered, setIsReordered] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isConfirmingSkip, setIsConfirmingSkip] = useState(false);

    // The clock stops while this is open, or the playing times on the screen would not be
    // the ones that are saved. It goes on after a cancel; otherwise there is nothing left
    // to start.
    useEffect(() => {
        let isOpen = true;
        let wasRunning = false;
        const open = async () => {
            const state = await window.api.getTournamentState();
            if (!isOpen) return;
            wasRunning = state.isActive && !state.isPaused;
            if (wasRunning) await window.api.pauseTimer();
            const loaded = await loadStandings();
            if (isOpen) setStandings(loaded);
        };
        open().catch((e) => {
            console.error('Failed to load standings', e);
            if (isOpen) setLoadFailed(true);
        });
        return () => {
            isOpen = false;
            if (wasRunning) window.api.startTimer().catch((e) => console.error('Failed to resume the clock', e));
        };
    }, []);

    const reorder = (next: Standings) => {
        setStandings(next);
        setIsReordered(true);
    };

    const archive = async (action: () => Promise<unknown>) => {
        setIsSaving(true);
        const isArchived = await run(action);
        setIsSaving(false);
        if (isArchived) onClose();
    };

    const handleSave = ({ survivors, eliminated }: Standings) =>
        archive(() =>
            window.api.finalizeTournament(
                survivors.map((row) => row.playerId),
                eliminated.map((row) => row.playerId),
            ),
        );

    return (
        <>
            <Modal
                title={t('finalize.title')}
                subtitle={t('finalize.subtitle')}
                size="lg"
                onEscape={isSaving || isReordered ? undefined : onClose}
                error={loadFailed ? t('finalize.loadFailed') : error}
                footer={
                    <>
                        <Button
                            variant="quietDanger"
                            className="mr-auto"
                            onClick={() => setIsConfirmingSkip(true)}
                            disabled={isSaving}
                        >
                            {t('finalize.skip')}
                        </Button>
                        <Button variant="quiet" onClick={onClose} disabled={isSaving}>
                            {t('common.cancel')}
                        </Button>
                        <Button
                            variant="primary"
                            onClick={() => standings && handleSave(standings)}
                            disabled={isSaving || !standings}
                        >
                            {t(isSaving ? 'finalize.saving' : 'finalize.confirm')}
                        </Button>
                    </>
                }
            >
                {!standings && !loadFailed && <p className="text-sm text-ink-muted">{t('common.loading')}</p>}
                {standings && (
                    <div className="space-y-6">
                        <StandingsTable
                            title={t('finalize.stillIn')}
                            hint={t('finalize.reorderHint')}
                            rows={standings.survivors}
                            firstPlace={1}
                            state={standings.state}
                            disabled={isSaving}
                            onReorder={(survivors) => reorder({ ...standings, survivors })}
                        />
                        <StandingsTable
                            title={t('finalize.eliminated')}
                            hint={t('finalize.eliminatedHint')}
                            rows={standings.eliminated}
                            firstPlace={standings.survivors.length + 1}
                            state={standings.state}
                            disabled={isSaving}
                            onReorder={(eliminated) => reorder({ ...standings, eliminated })}
                        />
                    </div>
                )}
            </Modal>
            {isConfirmingSkip && (
                <ConfirmationModal
                    onClose={() => setIsConfirmingSkip(false)}
                    onConfirm={() => {
                        setIsConfirmingSkip(false);
                        void archive(() => window.api.stopTournament());
                    }}
                    title={t('finalize.skipTitle')}
                    message={t('finalize.skipMessage')}
                    confirmButtonText={t('finalize.skip')}
                    isDestructive
                />
            )}
        </>
    );
};

interface StandingsTableProps {
    title: string;
    hint: string;
    rows: StandingRow[];
    firstPlace: number;
    state: TournamentState;
    disabled: boolean;
    onReorder: (rows: StandingRow[]) => void;
}

const StandingsTable: React.FC<StandingsTableProps> = ({
    title,
    hint,
    rows,
    firstPlace,
    state,
    disabled,
    onReorder,
}) => {
    const { t, formatMoney, formatDuration } = useSettings();
    if (rows.length === 0) return null;

    return (
        <section>
            <SectionTitle className="mb-1">{title}</SectionTitle>
            <p className="mb-3 text-xs text-ink-muted">{hint}</p>
            <Table
                isFlat
                columns={[
                    { label: t('finalize.colPlace'), className: 'w-16' },
                    { label: t('finalize.colPlayer'), className: 'min-w-40' },
                    { label: t('finalize.colPlaytime'), align: 'right', className: 'min-w-28 whitespace-nowrap' },
                    { label: t('finalize.colPrize'), align: 'right', className: 'min-w-24' },
                    { label: t('finalize.colEarnings'), align: 'right', className: 'min-w-28 whitespace-nowrap' },
                    { label: t('finalize.colOrder'), align: 'right', className: 'w-24' },
                ]}
            >
                {rows.map((row, i) => {
                    const place = firstPlace + i;
                    const prize = state.prizes.find((p) => p.place === place)?.amount ?? 0;
                    return (
                        <tr key={row.playerId}>
                            <td className={prize > 0 ? 'font-bold' : 'text-ink-muted'}>{placeLabel(place, t)}</td>
                            {/* Takes the width the other columns leave: a long name must never push
                                the order buttons out of sight. */}
                            <td className="w-full max-w-0">
                                <div className="flex items-center gap-2.5">
                                    <Avatar name={row.name} photoPath={row.photoPath} className="h-7 w-7 text-[11px]" />
                                    <span className="truncate font-semibold" title={row.name}>
                                        {row.name}
                                    </span>
                                </div>
                            </td>
                            <td className="whitespace-nowrap text-right text-ink-soft tabular">
                                {formatDuration(row.playtimeSec)}
                            </td>
                            <td
                                className={`whitespace-nowrap text-right ${prize > 0 ? 'font-bold' : 'text-ink-muted'}`}
                            >
                                {formatMoney(prize, state.currency)}
                            </td>
                            <td className="text-right">
                                <Earnings amount={prize - (state.entryFee ?? 0)} currency={state.currency} />
                            </td>
                            <td className="whitespace-nowrap !py-1.5 text-right">
                                <Button
                                    size="sm"
                                    variant="quiet"
                                    aria-label={`${t('common.moveUp')}: ${row.name}`}
                                    title={t('common.moveUp')}
                                    disabled={disabled || i === 0}
                                    onClick={() => onReorder(swap(rows, i, i - 1))}
                                >
                                    ↑
                                </Button>
                                <Button
                                    size="sm"
                                    variant="quiet"
                                    aria-label={`${t('common.moveDown')}: ${row.name}`}
                                    title={t('common.moveDown')}
                                    disabled={disabled || i === rows.length - 1}
                                    onClick={() => onReorder(swap(rows, i, i + 1))}
                                >
                                    ↓
                                </Button>
                            </td>
                        </tr>
                    );
                })}
            </Table>
        </section>
    );
};

export default FinalizeStandingsModal;
