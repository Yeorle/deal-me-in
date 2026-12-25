import React, { useEffect, useState } from 'react';
import type { SeatLocation, SeatMove, SeatMoveReason } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import Table from '../../ui/Table';

const REASON_KEY: Record<SeatMoveReason, TranslationKey> = {
    random: 'seatMoves.reasonRandom',
    manual: 'seatMoves.reasonManual',
    merge: 'seatMoves.reasonMerge',
    balance: 'seatMoves.reasonBalance',
    'final-table': 'seatMoves.reasonFinalTable',
};

// Who has to sit somewhere else, for the operator to announce.
const SeatMovePopup: React.FC = () => {
    const { t } = useSettings();
    const [moves, setMoves] = useState<SeatMove[]>([]);

    useEffect(
        () =>
            window.api.onSeatMoves((newMoves) => {
                // The operator just chose that seat, so there is nothing to tell them.
                if (newMoves.every((move) => move.reason === 'manual')) return;
                // Moves can arrive before the previous ones have been read.
                setMoves((previous) => [...previous, ...newMoves]);
            }),
        [],
    );

    if (moves.length === 0) return null;

    const describe = (location: SeatLocation) =>
        location.kind === 'unassigned'
            ? t('seatMoves.unassigned')
            : t('seatMoves.tableSeat', { table: location.tableNumber, seat: location.seatNumber });
    const close = () => setMoves([]);
    const reasons = [...new Set(moves.map((move) => move.reason))];

    return (
        <Modal
            title={t('seatMoves.title')}
            subtitle={reasons.map((reason) => t(REASON_KEY[reason])).join(' · ')}
            size="md"
            onEscape={close}
            footer={
                <Button variant="primary" onClick={close}>
                    {t('seatMoves.ok')}
                </Button>
            }
        >
            <Table
                columns={[
                    { label: t('seatMoves.player') },
                    { label: t('seatMoves.from') },
                    { label: t('seatMoves.to') },
                ]}
            >
                {moves.map((move, i) => (
                    <tr key={i}>
                        <td className="font-medium">{move.playerName}</td>
                        <td className="text-ink-soft">{describe(move.from)}</td>
                        <td className="font-medium">{describe(move.to)}</td>
                    </tr>
                ))}
            </Table>
        </Modal>
    );
};

export default SeatMovePopup;
