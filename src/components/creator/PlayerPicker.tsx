import React from 'react';
import type { PlayerRecord } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';

interface PlayerPickerProps {
    players: PlayerRecord[];
    selectedIds: number[];
    onChange: (ids: number[]) => void;
}

const PlayerPicker: React.FC<PlayerPickerProps> = ({ players, selectedIds, onChange }) => {
    const { t } = useSettings();
    return (
        <section>
            <div className="mb-1.5 flex items-center justify-between gap-3">
                <h3 className="text-micro uppercase text-ink-muted">{t('creator.selectPlayers')}</h3>
                <div>
                    <Button size="sm" variant="quiet" onClick={() => onChange(players.map((p) => p.id))}>
                        {t('creator.selectAll')}
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => onChange([])}>
                        {t('creator.deselectAll')}
                    </Button>
                </div>
            </div>
            <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto rounded border border-line p-3">
                {players.map((player) => {
                    const isSelected = selectedIds.includes(player.id);
                    return (
                        <button
                            key={player.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                                onChange(
                                    isSelected
                                        ? selectedIds.filter((id) => id !== player.id)
                                        : [...selectedIds, player.id],
                                )
                            }
                            className={`flex items-center gap-2 rounded border p-2.5 text-left transition-colors ${
                                isSelected ? 'border-accent bg-accent-50' : 'border-line hover:bg-surface-sunken'
                            }`}
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{player.name}</span>
                                <span className="block truncate text-xs text-ink-muted">{player.nickname}</span>
                            </span>
                            {/* Not by colour alone. */}
                            <span aria-hidden className={`text-accent ${isSelected ? '' : 'invisible'}`}>
                                ✓
                            </span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
};

export default PlayerPicker;
