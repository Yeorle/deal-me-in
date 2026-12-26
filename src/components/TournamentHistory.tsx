import React, { useState } from 'react';
import { useAction } from '../hooks/useAction';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import ConfirmationModal from '../ui/ConfirmationModal';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import Table from '../ui/Table';
import { formatEuropeanDateTime } from '../utils/format';
import RowName from './RowName';

const loadTournaments = () => window.api.getArchivedTournaments();

const TournamentHistory: React.FC = () => {
    const { t, formatMoney } = useSettings();
    const tournaments = useLoad(loadTournaments);
    const [idToDelete, setIdToDelete] = useState<number | null>(null);
    const { error, run, clearError } = useAction();

    const closeDialog = () => {
        setIdToDelete(null);
        clearError();
    };

    const handleDelete = async (id: number) => {
        if (!(await run(() => window.api.deleteTournament(id)))) return;
        closeDialog();
        tournaments.reload();
    };

    return (
        <Page title={t('history.title')}>
            {tournaments.status === 'failed' && <LoadError onRetry={tournaments.reload} />}
            {tournaments.status === 'ready' && (
                <Table
                    columns={[
                        { label: t('history.colTournament') },
                        { label: t('history.colWinner') },
                        { label: t('history.colPrizePool'), align: 'right', className: 'whitespace-nowrap' },
                        { label: t('common.actions'), align: 'right' },
                    ]}
                    empty={t('history.none')}
                >
                    {tournaments.data.map((at) => {
                        const hasResults = at.player_count > 0; // it can be archived without
                        return (
                            <tr key={at.id} className="relative transition-colors hover:bg-surface-raised">
                                <td className="w-full">
                                    <div className="flex">
                                        <RowName
                                            title={[at.name, at.structure_name].filter(Boolean).join('\n')}
                                            note={
                                                <div className="flex flex-wrap gap-x-4">
                                                    <span className="tabular">
                                                        {formatEuropeanDateTime(at.start_date)}
                                                    </span>
                                                    <span className="truncate">{at.structure_name}</span>
                                                </div>
                                            }
                                        >
                                            <RowLink to={`/history/${at.id}`}>{at.name}</RowLink>
                                        </RowName>
                                    </div>
                                </td>
                                <td>
                                    <div className="w-36 [overflow-wrap:anywhere] lg:w-56">
                                        {!hasResults && '–'}
                                        {hasResults &&
                                            (at.winner_name || (
                                                <span className="italic text-ink-muted">
                                                    {t('common.deletedPlayer')}
                                                </span>
                                            ))}
                                    </div>
                                </td>
                                <td className="whitespace-nowrap text-right tabular">
                                    {hasResults ? (
                                        <>
                                            {formatMoney(at.prize_pool, at.currency)}
                                            <div className="text-xs text-ink-muted">
                                                {t(
                                                    at.player_count === 1
                                                        ? 'history.playerCount'
                                                        : 'history.playersCount',
                                                    {
                                                        n: at.player_count,
                                                    },
                                                )}
                                            </div>
                                        </>
                                    ) : (
                                        '–'
                                    )}
                                </td>
                                <td className="text-right">
                                    <Button
                                        variant="quiet"
                                        size="sm"
                                        className="relative hover:!text-danger"
                                        aria-label={`${t('common.delete')}: ${at.name}`}
                                        onClick={() => setIdToDelete(at.id)}
                                    >
                                        {t('common.delete')}
                                    </Button>
                                </td>
                            </tr>
                        );
                    })}
                </Table>
            )}

            {idToDelete !== null && (
                <ConfirmationModal
                    onClose={closeDialog}
                    onConfirm={() => handleDelete(idToDelete)}
                    title={t('history.deleteArchiveTitle')}
                    message={t('history.deleteArchiveMessage')}
                    checkboxLabel={t('history.deleteArchiveCheckbox')}
                    confirmButtonText={t('history.deleteArchiveConfirm')}
                    isDestructive
                    error={error}
                />
            )}
        </Page>
    );
};

export default TournamentHistory;
