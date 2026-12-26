import React, { useMemo } from 'react';
import type { PlayerRecord } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import SectionTitle from '../../ui/SectionTitle';

interface PlayerPickerProps {
    players: PlayerRecord[];
    selectedIds: number[];
    onChange: (ids: number[]) => void;
}

const PlayerPicker: React.FC<PlayerPickerProps> = ({ players, selectedIds, onChange }) => {
    const { t, language } = useSettings();
    // By name, to find one among many. The roster has them in the order they were added.
    const sorted = useMemo(
        () => players.toSorted((a, b) => a.name.localeCompare(b.name, language, { numeric: true })),
        [players, language],
    );
    return (
        <section>
            <SectionTitle
                className="mb-1.5"
                aside={
                    <>
                        <span className="mr-2">
                            {t('creator.selectedCount', { n: selectedIds.length, total: players.length })}
                        </span>
                        <Button size="sm" variant="quiet" onClick={() => onChange(players.map((p) => p.id))}>
                            {t('creator.selectAll')}
                        </Button>
                        <Button size="sm" variant="quiet" className="-mr-3" onClick={() => onChange([])}>
                            {t('creator.deselectAll')}
                        </Button>
                    </>
                }
            >
                {t('nav.players')}
            </SectionTitle>
            <div className="grid grid-cols-3 gap-2">
                {sorted.map((player) => {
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
                            className={`flex min-h-[52px] items-center gap-2.5 rounded px-3 py-1.5 text-left transition-colors ${
                                isSelected
                                    ? 'bg-surface text-ink shadow-raised hover:bg-surface-raised'
                                    : 'bg-surface-well text-ink-muted shadow-well hover:text-ink'
                            }`}
                        >
                            <Tick isOn={isSelected} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold" title={player.name}>
                                    {player.name}
                                </span>
                                <span className="block truncate text-xs text-ink-muted">{player.nickname}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
};

const Tick: React.FC<{ isOn: boolean }> = ({ isOn }) => (
    <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] ${
            isOn ? 'bg-accent text-white' : 'border border-ink-muted'
        }`}
    >
        {isOn && (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-3.5 w-3.5">
                <path d="M3 8.5l3.2 3.2L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        )}
    </span>
);

export default PlayerPicker;
