import React from 'react';
import type { Table } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import Modal from '../../ui/Modal';

interface SeatPickerProps {
    playerName: string;
    tables: Table[];
    error: string | null;
    onClose: () => void;
    onPick: (tableNumber: number, seatNumber: number) => void;
}

// Choosing a seat without dragging. There is always a free one: a table opens for whoever
// would not have a seat.
const SeatPicker: React.FC<SeatPickerProps> = ({ playerName, tables, error, onClose, onPick }) => {
    const { t } = useSettings();
    return (
        <Modal
            title={t('manage.seatTitle', { name: playerName })}
            onClose={onClose}
            footer={<Button onClick={onClose}>{t('common.cancel')}</Button>}
        >
            <ErrorBanner message={error} />
            <div className="space-y-4">
                {tables.map((table) => {
                    const free = table.seats.filter((seat) => !seat.player);
                    if (free.length === 0) return null;
                    return (
                        <section key={table.tableNumber}>
                            <h3 className="mb-2 text-micro uppercase text-ink-muted">
                                {t('manage.table')} {table.tableNumber}
                            </h3>
                            <div className="flex flex-wrap gap-2">
                                {free.map(({ seatNumber }) => (
                                    <Button
                                        key={seatNumber}
                                        aria-label={t('seatMoves.tableSeat', {
                                            table: table.tableNumber,
                                            seat: seatNumber,
                                        })}
                                        onClick={() => onPick(table.tableNumber, seatNumber)}
                                    >
                                        {seatNumber}
                                    </Button>
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>
        </Modal>
    );
};

export default SeatPicker;
