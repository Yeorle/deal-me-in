import React, { useState } from 'react';
import type { PlayerRecord } from '../../shared/types';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import ConfirmationModal from '../ui/ConfirmationModal';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import Table from '../ui/Table';
import PlayerForm from './PlayerForm';

const loadPlayers = () => window.api.getPlayers();

const PlayerManagement: React.FC = () => {
    const { t } = useSettings();
    const players = useLoad(loadPlayers);
    const [playerToDelete, setPlayerToDelete] = useState<PlayerRecord | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const handleDelete = async (player: PlayerRecord) => {
        // On failure the dialog stays open and says why, so the operator knows that
        // nothing was deleted.
        try {
            const { deleted, runningTournaments } = await window.api.deletePlayer(player.id);
            if (!deleted) {
                setDeleteError(t('players.deleteInTournament', { names: runningTournaments.join(', ') }));
                return;
            }
            setPlayerToDelete(null);
            players.reload();
        } catch (error) {
            console.error('Failed to delete player:', error);
            setDeleteError(t('common.error'));
        }
    };

    return (
        <Page title={t('players.title')}>
            <PlayerForm
                onSave={async (form) => {
                    await window.api.addPlayer(form);
                    players.reload();
                }}
            />

            <div className="mt-8">
                {players.status === 'failed' && <LoadError onRetry={players.reload} />}
                {players.status === 'ready' && (
                    <Table
                        columns={[
                            { label: t('players.name') },
                            { label: t('players.nickname') },
                            { label: t('players.email') },
                            { label: t('common.actions'), align: 'right', className: 'w-32' },
                        ]}
                        empty={t('players.noPlayers')}
                    >
                        {players.data.map((player) => (
                            <tr key={player.id} className="relative transition-colors hover:bg-surface-sunken">
                                <td>
                                    <div className="flex items-center gap-3">
                                        <Avatar
                                            name={player.name}
                                            photoPath={player.photo_path}
                                            className="h-9 w-9 text-xs"
                                        />
                                        <RowLink to={`/players/${player.id}`}>{player.name}</RowLink>
                                    </div>
                                </td>
                                <td className="text-ink-soft">{player.nickname || '–'}</td>
                                <td className="text-ink-soft">{player.email || '–'}</td>
                                <td className="text-right">
                                    <Button
                                        variant="quiet"
                                        size="sm"
                                        className="relative hover:!text-danger"
                                        aria-label={`${t('common.delete')}: ${player.name}`}
                                        onClick={() => {
                                            setPlayerToDelete(player);
                                            setDeleteError(null);
                                        }}
                                    >
                                        {t('common.delete')}
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </div>

            {playerToDelete && (
                <ConfirmationModal
                    onClose={() => setPlayerToDelete(null)}
                    onConfirm={() => handleDelete(playerToDelete)}
                    title={t('players.confirmDeletionTitle', { name: playerToDelete.name })}
                    message={t('players.confirmDeletionMessage')}
                    checkboxLabel={t('players.confirmDeletionCheckbox')}
                    confirmButtonText={t('common.confirmDelete')}
                    isDestructive
                    error={deleteError}
                />
            )}
        </Page>
    );
};

export default PlayerManagement;
