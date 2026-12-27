import React from 'react';
import type { Table } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';

interface SeatChoiceProps {
    tables: Table[];
    onPick: (tableNumber: number, seatNumber: number) => void;
}

// Every free seat as a button, for choosing one without dragging.
const SeatChoice: React.FC<SeatChoiceProps> = ({ tables, onPick }) => {
    const { t } = useSettings();
    const withFreeSeats = tables
        .map(({ tableNumber, seats }) => ({ tableNumber, free: seats.filter((seat) => !seat.player) }))
        .filter(({ free }) => free.length > 0);

    if (withFreeSeats.length === 0) return <p className="text-sm text-ink-muted">{t('manage.noFreeSeat')}</p>;
    return (
        <div className="space-y-4">
            {withFreeSeats.map(({ tableNumber, free }) => (
                <div key={tableNumber}>
                    <h4 className="mb-1.5 text-xs font-medium text-ink-muted">
                        {t('manage.table')} {tableNumber}
                    </h4>
                    <div className="flex flex-wrap gap-2">
                        {free.map(({ seatNumber }) => (
                            <Button
                                key={seatNumber}
                                className="min-w-12"
                                aria-label={t('seatMoves.tableSeat', { table: tableNumber, seat: seatNumber })}
                                onClick={() => onPick(tableNumber, seatNumber)}
                            >
                                {seatNumber}
                            </Button>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default SeatChoice;
