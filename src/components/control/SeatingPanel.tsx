import React, { useRef, useState } from 'react';
import type { Offer, Player, PurchaseKind, Seat, TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useFocusRescue } from '../../hooks/useFocusRescue';
import { useSettings } from '../../i18n/useSettings';
import Avatar from '../../ui/Avatar';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import ErrorBanner from '../../ui/ErrorBanner';
import SectionTitle from '../../ui/SectionTitle';
import { bustedPlaces, placeLabel } from '../../utils/place';
import { countPurchases } from '../../utils/purchases';
import PlayerDialog from './PlayerDialog';
import SeatPicker from './SeatPicker';

// What can be used is raised.
const ROW = 'flex min-h-11 items-center gap-2.5 rounded bg-surface py-1 pl-3 pr-1 text-ink-muted shadow-raised';

// The dialog that is open, with the player it is about and what they had bought when it opened:
// someone else can record the same rebuy meanwhile.
type Dialog = { kind: 'bust' | 'unbust' | 'seat' | 'more'; player: Player; bought: Record<PurchaseKind, number> };

const SeatingPanel: React.FC<{ state: TournamentState; search: string }> = ({ state, search }) => {
    const { t, tn, formatMoney, formatNumber } = useSettings();
    const { error, run, clearError } = useAction();
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const panel = useRef<HTMLDivElement>(null);
    const rescueFocus = useFocusRescue(panel);
    const isBusy = useRef(false);
    const [recorded, setRecorded] = useState('');
    const [draggedId, setDraggedId] = useState<number | null>(null);

    const term = search.trim().toLowerCase();
    const isFound = ({ name, nickname }: Player) =>
        name.toLowerCase().includes(term) || !!nickname?.toLowerCase().includes(term);
    const waiting = state.unassignedPlayers.filter(isFound);
    // Places first: they count everyone who is out, not only who was found.
    const busted = bustedPlaces(state).filter(({ player }) => isFound(player));
    // A search leaves out empty seats, unless someone it found is waiting for one.
    const tables = state.tables
        .map((table) => ({
            tableNumber: table.tableNumber,
            seatCount: table.seats.length,
            playerCount: table.seats.filter((seat) => seat.player).length,
            seats: table.seats.filter((seat) =>
                seat.player ? isFound(seat.player) : term === '' || waiting.length > 0,
            ),
        }))
        .filter((table) => table.seats.length > 0);

    const closeDialog = () => {
        setDialog(null);
        clearError();
    };
    // On failure the dialog stays open and shows the error.
    const confirm = async (action: () => Promise<unknown>) => {
        // A worn mouse can click twice within a few milliseconds, and a second rebuy counts.
        if (isBusy.current) return;
        isBusy.current = true;
        const isDone = await run(action);
        isBusy.current = false;
        if (!isDone) return;
        setDialog(null);
        rescueFocus(); // the button that opened the dialog is often gone
    };
    const buy = async ({ player, bought }: Dialog, kind: PurchaseKind) => {
        await confirm(async () => {
            await window.api.buy(player.id, kind, bought[kind]);
            const { price } = state[kind]!;
            setRecorded(
                t(kind === 'rebuy' ? 'offers.rebuyRecorded' : 'offers.addOnRecorded', {
                    name: player.name,
                    price: formatMoney(price, state.currency),
                }),
            );
        });
    };
    // What a player bought, below their name.
    const purchasesOf = ({ id }: Player) => {
        const { rebuy: rebuys, addOn: addOns } = countPurchases(state, id);
        return [
            rebuys > 0 && tn(rebuys, 'offers.rebuyCount', 'offers.rebuysCount'),
            addOns > 0 && tn(addOns, 'offers.addOnCount', 'offers.addOnsCount'),
        ]
            .filter(Boolean)
            .join(', ');
    };

    const describeRebuy = ({ price, chips }: Offer) => ({
        price: formatMoney(price, state.currency),
        chips: formatNumber(chips),
    });
    const open = (kind: Dialog['kind'], player: Player) => {
        clearError();
        setDialog({ kind, player, bought: countPurchases(state, player.id) });
    };
    const draggable = (player: Player) => ({
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', player.name);
            setDraggedId(player.id);
        },
        onDragEnd: () => setDraggedId(null),
        className: `${ROW} cursor-grab active:cursor-grabbing ${draggedId === player.id ? 'opacity-40' : ''}`,
    });

    const actionButton = (kind: 'bust' | 'unbust' | 'seat', player: Player) => {
        const label = t(kind === 'seat' ? 'manage.seat' : kind === 'bust' ? 'manage.bust' : 'manage.unbust');
        return (
            <Button
                size="sm"
                variant={kind === 'bust' ? 'quietDanger' : 'quietAccent'}
                className="shrink-0"
                aria-label={`${label}: ${player.name}`}
                onClick={() => open(kind, player)}
            >
                {label}
            </Button>
        );
    };

    return (
        <div ref={panel} tabIndex={-1} className="[outline-style:none]">
            {!dialog && <ErrorBanner message={error} onDismiss={clearError} />}
            {/* Everyone else sees it below the name of the player. */}
            <p role="status" className="sr-only">
                {recorded}
            </p>
            {/* The night cannot go on while anyone waits, so this shows during a search as well. */}
            {state.unassignedPlayers.length > 0 && (
                <section className="mb-6 rounded-lg bg-accent-100 p-4 ring-1 ring-inset ring-accent-200">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-bold tracking-tight">
                                {tn(
                                    state.unassignedPlayers.length,
                                    'manage.playerNeedsSeat',
                                    'manage.playersNeedSeats',
                                )}
                            </h3>
                            <p className="mt-0.5 text-xs text-ink-soft">
                                {t('manage.needSeatsHint')} {state.tables.length > 0 && t('manage.dragHint')}
                            </p>
                        </div>
                        <Button
                            variant="primary"
                            className="shrink-0"
                            onClick={() => run(() => window.api.randomizeSeating())}
                        >
                            {t('manage.randomize')}
                        </Button>
                    </div>
                    {waiting.length > 0 && (
                        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-x-4 gap-y-1.5">
                            {waiting.map((player) => (
                                <li key={player.id} {...draggable(player)}>
                                    <PlayerName player={player} note={purchasesOf(player)} />
                                    <span className="flex shrink-0">
                                        {state.tables.length > 0 && actionButton('seat', player)}
                                        {actionButton('bust', player)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {/* Busted players are next to the tables, or below when two tables would not fit
                next to each other anymore. */}
            <div className="flex flex-wrap items-start gap-6">
                {tables.length > 0 && (
                    <div
                        className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(18rem,1fr))] items-start gap-6"
                        style={{
                            flex: `999 1 ${tables.length === 1 ? 18 : 37.5}rem`,
                            maxWidth: `${tables.length * 32}rem`, // or Bust is too far from the name
                        }}
                    >
                        {tables.map((table) => (
                            <TableSeats
                                key={table.tableNumber}
                                {...table}
                                isDragging={draggedId !== null}
                                onDrop={(seatNumber) => {
                                    if (draggedId === null) return;
                                    setDraggedId(null);
                                    void run(() => window.api.seatPlayer(draggedId, table.tableNumber, seatNumber));
                                }}
                                draggable={draggable}
                                purchasesOf={purchasesOf}
                                renderActions={(player) => (
                                    <span className="flex shrink-0">
                                        <MoreButton player={player} onClick={() => open('more', player)} />
                                        {actionButton('bust', player)}
                                    </span>
                                )}
                            />
                        ))}
                    </div>
                )}

                {busted.length > 0 && (
                    <section className="min-w-0 flex-[1_1_16rem]">
                        <SectionTitle
                            aside={t('manage.playersLeft', { n: state.playersRemaining, total: state.totalEntries })}
                        >
                            {t('manage.busted')}
                        </SectionTitle>
                        <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-x-6">
                            {busted.map(({ player, place }) => (
                                <li
                                    key={player.id}
                                    className="flex min-h-[50px] items-center gap-2 border-b border-line-strong text-sm"
                                >
                                    <span className="min-w-9 shrink-0 text-xs text-ink-muted tabular">
                                        {placeLabel(place, t)}
                                    </span>
                                    <span className="mr-auto min-w-0">
                                        <span className="block truncate font-medium" title={player.name}>
                                            {player.name}
                                        </span>
                                        {/* A button of its own would take the room of the name. */}
                                        {purchasesOf(player) && (
                                            <button
                                                type="button"
                                                className="-my-1 block max-w-full truncate py-1 text-xs text-ink-muted underline underline-offset-2 hover:text-ink"
                                                aria-label={`${purchasesOf(player)}: ${player.name}`}
                                                onClick={() => open('more', player)}
                                            >
                                                {purchasesOf(player)}
                                            </button>
                                        )}
                                    </span>
                                    {actionButton('unbust', player)}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            {tables.length + waiting.length + busted.length === 0 && (
                <p className="py-16 text-center text-sm text-ink-muted">
                    {term ? t('manage.noPlayersFound', { q: search }) : t('manage.noPlayersSeated')}
                </p>
            )}

            {dialog?.kind === 'bust' && (
                <ConfirmationModal
                    onClose={closeDialog}
                    onConfirm={() => confirm(() => window.api.bustPlayer(dialog.player.id))}
                    error={error}
                    title={t('manage.bustTitle')}
                    // Whoever buys in again right away keeps their seat, and was never out.
                    message={
                        state.rebuy?.isOpen
                            ? t('offers.bustMessage', { name: dialog.player.name, ...describeRebuy(state.rebuy) })
                            : t('manage.bustMessage', { name: dialog.player.name })
                    }
                    alternativeText={state.rebuy?.isOpen ? t('offers.rebuy') : undefined}
                    onAlternative={() => buy(dialog, 'rebuy')}
                    confirmButtonText={t('manage.bustConfirm')}
                    isDestructive
                />
            )}
            {dialog?.kind === 'unbust' && (
                <ConfirmationModal
                    onClose={closeDialog}
                    onConfirm={() => confirm(() => window.api.unbustPlayer(dialog.player.id))}
                    error={error}
                    title={t('manage.unbustTitle')}
                    message={
                        state.rebuy
                            ? t('offers.unbustMessage', { name: dialog.player.name, ...describeRebuy(state.rebuy) })
                            : t('manage.unbustMessage', { name: dialog.player.name })
                    }
                    note={
                        state.rebuy && !state.rebuy.isOpen
                            ? t('offers.rebuysClosed', { n: state.rebuy.lastLevel ?? 0 })
                            : undefined
                    }
                    alternativeText={state.rebuy ? t('offers.rebuy') : undefined}
                    onAlternative={() => buy(dialog, 'rebuy')}
                    confirmButtonText={t('manage.unbust')}
                />
            )}
            {dialog?.kind === 'more' && (
                <PlayerDialog
                    player={dialog.player}
                    state={state}
                    error={error}
                    onClose={closeDialog}
                    onMove={(tableNumber, seatNumber) =>
                        confirm(() => window.api.seatPlayer(dialog.player.id, tableNumber, seatNumber))
                    }
                    onBuy={(kind) => buy(dialog, kind)}
                    onRemove={(kind) => confirm(() => window.api.removePurchase(dialog.player.id, kind))}
                />
            )}
            {dialog?.kind === 'seat' && (
                <SeatPicker
                    playerName={dialog.player.name}
                    tables={state.tables}
                    error={error}
                    onClose={closeDialog}
                    onPick={(tableNumber, seatNumber) =>
                        confirm(() => window.api.seatPlayer(dialog.player.id, tableNumber, seatNumber))
                    }
                />
            )}
        </div>
    );
};

interface TableSeatsProps {
    tableNumber: number;
    seatCount: number;
    playerCount: number;
    seats: Seat[]; // the ones to show
    isDragging: boolean; // someone is being dragged: show where they can be dropped
    onDrop: (seatNumber: number) => void;
    draggable: (player: Player) => React.HTMLAttributes<HTMLLIElement>;
    purchasesOf: (player: Player) => string;
    renderActions: (player: Player) => React.ReactNode;
}

const TableSeats: React.FC<TableSeatsProps> = ({
    tableNumber,
    seatCount,
    playerCount,
    seats,
    isDragging,
    onDrop,
    draggable,
    purchasesOf,
    renderActions,
}) => {
    const { t } = useSettings();
    const [seatUnderMouse, setSeatUnderMouse] = useState<number | null>(null);
    const title = `${t('manage.table')} ${tableNumber}`;

    const emptySeatClass = (seatNumber: number) => {
        if (!isDragging) return 'bg-surface-well text-ink-muted shadow-well';
        return seatNumber === seatUnderMouse
            ? 'bg-accent font-semibold text-white'
            : 'bg-accent-100 font-semibold text-accent-700 ring-2 ring-inset ring-accent';
    };

    return (
        <section className="min-w-0">
            <SectionTitle aside={t('manage.seatsTaken', { n: playerCount, total: seatCount })}>{title}</SectionTitle>
            <ul aria-label={title} className="space-y-1.5">
                {seats.map(({ seatNumber, player }) =>
                    player ? (
                        <li key={seatNumber} {...draggable(player)}>
                            <SeatNumber n={seatNumber} />
                            <PlayerName player={player} note={purchasesOf(player)} />
                            {renderActions(player)}
                        </li>
                    ) : (
                        <li
                            key={seatNumber}
                            onDragOver={(e) => {
                                if (!isDragging) return;
                                e.preventDefault(); // allows the drop
                                e.dataTransfer.dropEffect = 'move';
                                setSeatUnderMouse(seatNumber);
                            }}
                            onDragLeave={() => setSeatUnderMouse(null)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setSeatUnderMouse(null);
                                onDrop(seatNumber);
                            }}
                            className={`flex min-h-11 items-center gap-2.5 rounded px-3 text-sm ${emptySeatClass(seatNumber)}`}
                        >
                            <SeatNumber n={seatNumber} />
                            {t(isDragging ? 'manage.dropHere' : 'manage.empty')}
                        </li>
                    ),
                )}
            </ul>
        </section>
    );
};

const SeatNumber: React.FC<{ n: number }> = ({ n }) => <span className="w-5 shrink-0 text-xs tabular">{n}</span>;

// The icon is drawn here: the character ⋯ looks different on every system.
const MoreButton: React.FC<{ player: Player; onClick: () => void }> = ({ player, onClick }) => {
    const { t } = useSettings();
    return (
        <Button
            size="sm"
            variant="quiet"
            aria-label={`${t('manage.more')}: ${player.name}`}
            title={t('manage.more')}
            onClick={onClick}
        >
            <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className="h-4 w-4">
                <circle cx="3" cy="8" r="1.5" />
                <circle cx="8" cy="8" r="1.5" />
                <circle cx="13" cy="8" r="1.5" />
            </svg>
        </Button>
    );
};

const PlayerName: React.FC<{ player: Player; note: string }> = ({ player, note }) => (
    <>
        {/* A photo under the mouse would be dragged instead of the player. */}
        <Avatar name={player.name} photoPath={player.photo_path} className="pointer-events-none h-7 w-7 text-[11px]" />
        <span className="mr-auto min-w-0">
            <span className="block truncate text-sm font-semibold text-ink" title={player.name}>
                {player.name}
            </span>
            {note && <span className="block truncate text-xs leading-4">{note}</span>}
        </span>
    </>
);

export default SeatingPanel;
