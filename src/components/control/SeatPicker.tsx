import React from 'react';
import type { Table } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import SectionTitle from '../../ui/SectionTitle';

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
            onEscape={onClose}
            error={error}
            footer={<Button onClick={onClose}>{t('common.cancel')}</Button>}
        >
            <div className="space-y-5">
                {tables.map((table) => {
                    const free = table.seats.filter((seat) => !seat.player);
                    if (free.length === 0) return null;
                    return (
                        <section key={table.tableNumber}>
                            <SectionTitle>
                                {t('manage.table')} {table.tableNumber}
                            </SectionTitle>
                            <div className="flex flex-wrap gap-2">
                                {free.map(({ seatNumber }) => (
                                    <Button
                                        key={seatNumber}
                                        className="min-w-12"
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
