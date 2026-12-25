import React, { useState } from 'react';
import type { Player, Table, TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import ErrorBanner from '../../ui/ErrorBanner';
import { inputClass } from '../../ui/inputClass';
import SeatPicker from './SeatPicker';

const GRID = 'grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3';

// The dialog that is open, with the player it is about.
type Dialog = { kind: 'bust' | 'unbust' | 'seat'; player: Player };

const SeatingPanel: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t } = useSettings();
    const { error, run, clearError } = useAction();
    const [search, setSearch] = useState('');
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [draggedId, setDraggedId] = useState<number | null>(null);

    const term = search.trim().toLowerCase();
    const isFound = ({ name, nickname }: Player) =>
        name.toLowerCase().includes(term) || !!nickname?.toLowerCase().includes(term);
    const waiting = state.unassignedPlayers.filter(isFound);
    const busted = state.bustedPlayers.filter(isFound);
    // A search leaves out empty seats, unless someone it found is waiting for one.
    const tables = state.tables
        .map((table) => ({
            ...table,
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
        if (await run(action)) setDialog(null);
    };

    const actionButton = (kind: Dialog['kind'], player: Player) => {
        const label = t(kind === 'seat' ? 'manage.seat' : kind === 'bust' ? 'manage.bust' : 'manage.unbust');
        return (
            <Button
                size="sm"
                variant="quiet"
                className={kind === 'bust' ? 'hover:!text-danger' : ''}
                aria-label={`${label}: ${player.name}`}
                onClick={() => {
                    clearError();
                    setDialog({ kind, player });
                }}
            >
                {label}
            </Button>
        );
    };

    return (
        <div>
            {!dialog && <ErrorBanner message={error} onDismiss={clearError} />}
            <input
                type="search"
                aria-label={t('manage.searchPlaceholder')}
                placeholder={t('manage.searchPlaceholder')}
                className={`${inputClass} mb-5`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />

            <div className="space-y-6">
                {tables.map((table) => (
                    <TableCard
                        key={table.tableNumber}
                        table={table}
                        isDragging={draggedId !== null}
                        onDrop={(seatNumber) => {
                            if (draggedId === null) return;
                            setDraggedId(null);
                            void run(() => window.api.seatPlayer(draggedId, table.tableNumber, seatNumber));
                        }}
                        renderAction={(player) => actionButton('bust', player)}
                    />
                ))}

                {waiting.length > 0 && (
                    <section className="border-t border-line pt-5">
                        <div className="mb-3 flex items-center justify-between gap-4">
                            <h3 className="text-micro font-medium uppercase text-ink-muted">
                                {t('manage.unassigned')} ({waiting.length}){' '}
                                {state.tables.length > 0 && (
                                    <span className="font-normal normal-case tracking-normal">
                                        {t('manage.dragOnto')}
                                    </span>
                                )}
                            </h3>
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={() => run(() => window.api.randomizeSeating())}
                            >
                                {t('manage.randomize')}
                            </Button>
                        </div>
                        <ul className={GRID}>
                            {waiting.map((player) => (
                                <li
                                    key={player.id}
                                    draggable
                                    onDragStart={(e) => {
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('text/plain', player.name);
                                        setDraggedId(player.id);
                                    }}
                                    onDragEnd={() => setDraggedId(null)}
                                    className={`flex cursor-grab items-center gap-1 rounded border border-line bg-surface px-3 py-1.5 transition-colors hover:border-line-strong active:cursor-grabbing ${draggedId === player.id ? 'opacity-40' : ''}`}
                                >
                                    <span className="mr-auto truncate text-sm font-medium" title={player.name}>
                                        {player.name}
                                    </span>
                                    {state.tables.length > 0 && actionButton('seat', player)}
                                    {actionButton('bust', player)}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {busted.length > 0 && (
                    <section className="border-t border-line pt-5">
                        <h3 className="mb-3 text-micro font-medium uppercase text-ink-muted">
                            {t('manage.busted')} ({busted.length})
                        </h3>
                        <ul className={GRID}>
                            {busted.map((player) => (
                                <li
                                    key={player.id}
                                    className="flex items-center gap-2 rounded border border-line bg-surface-raised px-3 py-1.5"
                                >
                                    <span
                                        className="mr-auto truncate text-sm text-ink-muted line-through"
                                        title={player.name}
                                    >
                                        {player.name}
                                    </span>
                                    {actionButton('unbust', player)}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {tables.length + waiting.length + busted.length === 0 && (
                    <p className="py-16 text-center text-sm text-ink-muted">
                        {term ? t('manage.noPlayersFound', { q: search }) : t('manage.noPlayersSeated')}
                    </p>
                )}
            </div>

            {dialog?.kind === 'bust' && (
                <ConfirmationModal
                    onClose={closeDialog}
                    onConfirm={() => confirm(() => window.api.bustPlayer(dialog.player.id))}
                    error={error}
                    title={t('manage.bustTitle')}
                    message={t('manage.bustMessage', { name: dialog.player.name })}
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
                    message={t('manage.unbustMessage', { name: dialog.player.name })}
                    confirmButtonText={t('manage.unbust')}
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

interface TableCardProps {
    table: Table;
    isDragging: boolean; // someone is being dragged: show where they can be dropped
    onDrop: (seatNumber: number) => void;
    renderAction: (player: Player) => React.ReactNode;
}

const TableCard: React.FC<TableCardProps> = ({ table, isDragging, onDrop, renderAction }) => {
    const { t } = useSettings();
    const [seatUnderMouse, setSeatUnderMouse] = useState<number | null>(null);

    return (
        <section className="rounded border border-line bg-surface-raised p-4">
            <h3 className="mb-3 text-micro font-medium uppercase text-ink-muted">
                {t('manage.table')} {table.tableNumber}
            </h3>
            <ul className={GRID}>
                {table.seats.map(({ seatNumber, player }) => {
                    if (player) {
                        return (
                            <li
                                key={seatNumber}
                                className="flex items-center gap-2 rounded border border-line bg-surface px-3 py-1.5"
                            >
                                <SeatNumber n={seatNumber} />
                                <span className="mr-auto truncate text-sm font-medium" title={player.name}>
                                    {player.name}
                                </span>
                                {renderAction(player)}
                            </li>
                        );
                    }
                    const isTarget = isDragging && seatUnderMouse === seatNumber;
                    return (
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
                            className={`flex min-h-[2.75rem] items-center gap-2 rounded border border-dashed px-3 py-1.5 transition-colors ${
                                isDragging ? 'border-accent' : 'border-line-strong'
                            } ${isTarget ? 'bg-accent-50' : 'bg-surface'}`}
                        >
                            <SeatNumber n={seatNumber} />
                            <span className="text-sm text-ink-muted">
                                {t(isDragging ? 'manage.dropHere' : 'manage.empty')}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

const SeatNumber: React.FC<{ n: number }> = ({ n }) => (
    <span className="w-5 text-micro text-ink-muted tabular">{n}</span>
);

export default SeatingPanel;
