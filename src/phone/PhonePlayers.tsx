import React, { useState } from 'react';
import type { Player, TournamentState } from '../../shared/types';
import UndoButton from '../components/control/UndoButton';
import { useAction } from '../hooks/useAction';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import { inputClass } from '../ui/inputClass';
import SectionTitle from '../ui/SectionTitle';
import { bustedPlaces, placeLabel } from '../utils/place';
import { usePurchases } from '../hooks/usePurchases';
import PlayerSheet from './PlayerSheet';

const FEW_PLAYERS = 10; // who are found faster without searching

interface PhonePlayersProps {
    state: TournamentState;
    children: React.ReactNode; // messages, above the players
}

// Everyone in the tournament. A tap on a player shows what can be done with them.
const PhonePlayers: React.FC<PhonePlayersProps> = ({ state, children }) => {
    const { t, tn } = useSettings();
    const { error, run, clearError } = useAction();
    const describePurchases = usePurchases(state);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Player | null>(null);

    const term = search.trim().toLowerCase();
    const isFound = ({ name, nickname }: Player) =>
        name.toLowerCase().includes(term) || !!nickname?.toLowerCase().includes(term);
    const waiting = state.unassignedPlayers.filter(isFound);
    // Places first: they count everyone who is out, not only who was found.
    const busted = bustedPlaces(state).filter(({ player }) => isFound(player));
    const tables = state.tables
        .map((table) => ({
            ...table,
            taken: table.seats.filter((seat) => seat.player).length,
            shown: table.seats.filter((seat) => (seat.player ? isFound(seat.player) : term === '')),
        }))
        .filter(({ shown }) => shown.length > 0);

    const row = (player: Player, label: string) => (
        <PlayerRow
            player={player}
            label={label}
            note={describePurchases(player.id)}
            onClick={() => setSelected(player)}
        />
    );

    return (
        <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-6 pt-3">
            <div className="empty:hidden [&>:last-child]:mb-0">
                {children}
                <ErrorBanner message={error} onDismiss={clearError} />
            </div>
            <div className="-mb-3 flex flex-wrap items-center justify-between gap-2">
                <UndoButton lastAction={state.undo} isWide />
                {state.totalEntries > FEW_PLAYERS && (
                    <input
                        type="search"
                        aria-label={t('manage.searchPlaceholder')}
                        placeholder={t('manage.searchShort')}
                        // Smaller letters make an iPhone zoom in.
                        className={`${inputClass} min-w-28 flex-1 !text-base`}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                )}
            </div>

            {/* The night cannot go on while anyone waits, so this shows during a search as well. */}
            {state.unassignedPlayers.length > 0 && (
                <section className="rounded-xl bg-accent-100 p-3 ring-1 ring-inset ring-accent-200">
                    <h2 className="px-1 text-lg font-bold tracking-tight">
                        {tn(state.unassignedPlayers.length, 'manage.playerNeedsSeat', 'manage.playersNeedSeats')}
                    </h2>
                    <p className="mb-3 px-1 text-sm text-ink-soft">{t('manage.needSeatsHint')}</p>
                    <Button
                        variant="primary"
                        className="min-h-12 w-full !text-base"
                        onClick={() => run(() => window.api.randomizeSeating())}
                    >
                        {t('manage.randomize')}
                    </Button>
                    <ul className="mt-3 space-y-2 empty:hidden">
                        {waiting.map((player) => (
                            <li key={player.id}>{row(player, '')}</li>
                        ))}
                    </ul>
                </section>
            )}

            {tables.map(({ tableNumber, seats, shown, taken }) => (
                <section key={tableNumber}>
                    <SectionTitle aside={t('manage.seatsTaken', { n: taken, total: seats.length })}>
                        {t('manage.table')} {tableNumber}
                    </SectionTitle>
                    <ul aria-label={`${t('manage.table')} ${tableNumber}`} className="space-y-2">
                        {shown.map(({ seatNumber, player }) => (
                            <li key={seatNumber}>
                                {player ? (
                                    row(player, String(seatNumber))
                                ) : (
                                    <div className="flex min-h-11 items-center gap-3 rounded-lg bg-surface-well px-3.5 text-sm text-ink-muted shadow-well">
                                        <span className="w-5 tabular">{seatNumber}</span>
                                        {t('manage.empty')}
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            ))}

            {busted.length > 0 && (
                <section>
                    <SectionTitle
                        aside={t('manage.playersLeft', { n: state.playersRemaining, total: state.totalEntries })}
                    >
                        {t('manage.busted')}
                    </SectionTitle>
                    <ul className="space-y-2">
                        {busted.map(({ player, place }) => (
                            <li key={player.id}>{row(player, placeLabel(place, t))}</li>
                        ))}
                    </ul>
                </section>
            )}

            {term !== '' && tables.length + waiting.length + busted.length === 0 && (
                <p className="py-10 text-center text-sm text-ink-muted">{t('manage.noPlayersFound', { q: search })}</p>
            )}

            {selected && (
                <PlayerSheet key={selected.id} player={selected} state={state} onClose={() => setSelected(null)} />
            )}
        </main>
    );
};

interface PlayerRowProps {
    player: Player;
    label: string; // the seat or the place
    note: string;
    onClick: () => void;
}

const PlayerRow: React.FC<PlayerRowProps> = ({ player, label, note, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg bg-surface px-3.5 py-1.5 text-left shadow-raised active:bg-surface-raised"
    >
        {label && <span className="min-w-5 shrink-0 text-sm text-ink-muted tabular">{label}</span>}
        <Avatar name={player.name} className="h-9 w-9 text-[13px]" />
        <span className="mr-auto min-w-0">
            <span className="block truncate text-[17px] font-semibold leading-6">{player.name}</span>
            {note && <span className="block truncate text-sm leading-5 text-ink-muted">{note}</span>}
        </span>
        <svg
            aria-hidden
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-[18px] w-[18px] shrink-0 text-ink-muted"
        >
            <path d="M6 3.5 10.5 8 6 12.5" />
        </svg>
    </button>
);

export default PhonePlayers;
