import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayerRecord } from '../../shared/types';
import { useSettings } from '../i18n/useSettings';
import { mediaUrl } from '../utils/media';
import { defaultAvatar } from '../utils/avatar';
import ConfirmationModal from './ConfirmationModal';

const PlayerManagement: React.FC = () => {
    const { t } = useSettings();
    const navigate = useNavigate();
    const [players, setPlayers] = useState<PlayerRecord[]>([]);

    const [name, setName] = useState('');
    const [nickname, setNickname] = useState('');
    const [email, setEmail] = useState('');
    const [photoPath, setPhotoPath] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState(false);

    const [playerToDelete, setPlayerToDelete] = useState<number | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const fetchPlayers = async () => {
        try {
            const result = await window.api.getPlayers();
            setPlayers(result);
        } catch (error) {
            console.error('Failed to fetch players:', error);
        }
    };

    useEffect(() => {
        void fetchPlayers();
    }, []);

    const resetForm = () => {
        setName('');
        setNickname('');
        setEmail('');
        setPhotoPath('');
    };

    const handleAddPlayer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || isSaving) return;
        setIsSaving(true);
        setSaveError(false);
        try {
            await window.api.addPlayer({ name, nickname, email, photoPath });
            resetForm();
            void fetchPlayers();
        } catch (error) {
            console.error('Failed to save player:', error);
            setSaveError(true);
        } finally {
            setIsSaving(false);
        }
    };

    const confirmDeleteClick = (id: number, e: React.MouseEvent) => {
        e.stopPropagation();
        setPlayerToDelete(id);
        setDeleteError(null);
    };

    const handleDelete = async () => {
        if (playerToDelete === null) return;
        // On failure the dialog stays open and says why, so the operator knows
        // that nothing was deleted.
        try {
            const { deleted, runningTournaments } = await window.api.deletePlayer(playerToDelete);
            if (!deleted) {
                setDeleteError(t('players.deleteInTournament', { names: runningTournaments.join(', ') }));
                return;
            }
            setPlayerToDelete(null);
            void fetchPlayers();
        } catch (error) {
            console.error('Failed to delete player:', error);
            setDeleteError(t('common.error'));
        }
    };

    const inputClass =
        'w-full bg-surface border border-line rounded px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors';

    return (
        <div className="px-10 py-10 max-w-6xl">
            <h2 className="text-xl font-semibold tracking-tight mb-8">{t('players.title')}</h2>

            <form onSubmit={handleAddPlayer} className="mb-8 bg-surface border border-line rounded p-5">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-sm font-medium text-ink">{t('players.addNewPlayer')}</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div>
                        <label className="block text-micro uppercase text-ink-muted mb-1.5">{t('players.name')}</label>
                        <input
                            type="text"
                            placeholder={t('players.name')}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className="block text-micro uppercase text-ink-muted mb-1.5">
                            {t('players.nickname')}
                        </label>
                        <input
                            type="text"
                            placeholder={t('players.nickname')}
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className="block text-micro uppercase text-ink-muted mb-1.5">{t('players.email')}</label>
                        <input
                            type="email"
                            placeholder={t('players.email')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className="block text-micro uppercase text-ink-muted mb-1.5">{t('players.photo')}</label>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) {
                                    setPhotoPath(window.api.getPathForFile(file));
                                }
                            }}
                            className="block w-full text-sm text-ink-soft file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-line file:text-xs file:font-medium file:bg-surface file:text-ink hover:file:bg-surface-sunken file:transition-colors file:cursor-pointer"
                        />
                    </div>
                </div>
                <div className="mt-5 flex justify-end items-center gap-3">
                    {saveError && <span className="text-xs text-danger">{t('common.error')}</span>}
                    <button
                        type="submit"
                        disabled={isSaving}
                        className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                            isSaving
                                ? 'bg-line text-ink-faint cursor-not-allowed'
                                : 'bg-accent text-white hover:bg-accent-600'
                        }`}
                    >
                        {t('players.addPlayer')}
                    </button>
                </div>
            </form>

            <div className="bg-surface border border-line rounded overflow-hidden">
                <table className="min-w-full text-sm">
                    <thead className="bg-surface-raised border-b border-line text-micro uppercase text-ink-muted">
                        <tr>
                            <th className="px-5 py-3 text-left font-medium w-16">{t('players.id')}</th>
                            <th className="px-5 py-3 text-left font-medium w-20">{t('players.photo')}</th>
                            <th className="px-5 py-3 text-left font-medium">{t('players.name')}</th>
                            <th className="px-5 py-3 text-left font-medium">{t('players.nickname')}</th>
                            <th className="px-5 py-3 text-left font-medium">{t('players.email')}</th>
                            <th className="px-5 py-3 text-right font-medium w-32">{t('common.actions')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                        {players.map((player) => (
                            <tr
                                key={player.id}
                                onClick={() => navigate(`/players/${player.id}`)}
                                className="hover:bg-surface-sunken transition-colors cursor-pointer"
                            >
                                <td className="px-5 py-3 text-ink-faint tabular">{player.id}</td>
                                <td className="px-5 py-3">
                                    <img
                                        src={player.photo_path ? mediaUrl(player.photo_path) : defaultAvatar}
                                        onError={(e) => {
                                            const target = e.target as HTMLImageElement;
                                            target.src = defaultAvatar;
                                        }}
                                        alt={player.name}
                                        className="w-9 h-9 rounded-full object-cover border border-line"
                                    />
                                </td>
                                <td className="px-5 py-3 text-ink font-medium">{player.name}</td>
                                <td className="px-5 py-3 text-ink-soft">{player.nickname || '-'}</td>
                                <td className="px-5 py-3 text-ink-soft">{player.email || '-'}</td>
                                <td className="px-5 py-3 text-right">
                                    <button
                                        onClick={(e) => confirmDeleteClick(player.id, e)}
                                        className="text-ink-muted hover:text-danger text-xs font-medium transition-colors"
                                    >
                                        {t('common.delete')}
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {players.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-5 py-8 text-center text-sm text-ink-muted">
                                    {t('players.noPlayers')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <ConfirmationModal
                isOpen={playerToDelete !== null}
                onClose={() => setPlayerToDelete(null)}
                onConfirm={handleDelete}
                title={t('common.confirmDeletion')}
                message={t('players.confirmDeletionMessage')}
                checkboxLabel={t('players.confirmDeletionCheckbox')}
                confirmButtonText={t('common.confirmDelete')}
                isDestructive={true}
                error={deleteError}
            />
        </div>
    );
};

export default PlayerManagement;
