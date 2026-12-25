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
import { formatCurrencyWith, formatEuropeanDateTime } from '../utils/format';

const loadTournaments = () => window.api.getArchivedTournaments();

const TournamentHistory: React.FC = () => {
    const { t, language } = useSettings();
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
                        { label: t('history.colDate') },
                        { label: t('history.colName') },
                        { label: t('history.colStructure') },
                        { label: t('history.colPlayers'), align: 'right' },
                        { label: t('history.colWinner') },
                        { label: t('history.colPrizePool'), align: 'right' },
                        { label: t('common.actions'), align: 'right', className: 'w-24' },
                    ]}
                    empty={t('history.none')}
                >
                    {tournaments.data.map((at) => {
                        const hasResults = at.player_count > 0; // it can be archived without
                        return (
                            <tr key={at.id} className="relative transition-colors hover:bg-surface-sunken">
                                <td className="whitespace-nowrap text-ink-soft tabular">
                                    {formatEuropeanDateTime(at.start_date)}
                                </td>
                                <td>
                                    <RowLink to={`/history/${at.id}`}>{at.name}</RowLink>
                                </td>
                                <td className="text-ink-soft">{at.structure_name || '–'}</td>
                                <td className="text-right text-ink-soft tabular">
                                    {hasResults ? at.player_count : '–'}
                                </td>
                                <td className="text-ink-soft">
                                    {hasResults ? at.winner_name || t('common.deletedPlayer') : '–'}
                                </td>
                                <td className="text-right text-ink-soft tabular">
                                    {hasResults ? formatCurrencyWith(at.prize_pool, at.currency, language) : '–'}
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
