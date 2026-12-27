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
    undo: 'seatMoves.reasonUndo',
};

// Who has to sit somewhere else, for the operator to announce.
const SeatMovePopup: React.FC = () => {
    const { t } = useSettings();
    const [moves, setMoves] = useState<SeatMove[]>([]);

    useEffect(
        () =>
            window.api.onSeatMoves((newMoves) => {
                // Nobody has to move: the operator just chose that seat, or undid the draw.
                if (newMoves.every((move) => move.reason === 'manual' || move.to.kind === 'unassigned')) return;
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
                isFlat
                columns={[
                    { label: t('seatMoves.player') },
                    { label: t('seatMoves.from') },
                    { label: t('seatMoves.to') },
                ]}
            >
                {moves.map((move, i) => (
                    <tr key={i}>
                        {/* Read aloud, so the names are never cut off. */}
                        <td className="break-words text-base font-semibold">{move.playerName}</td>
                        <td className="whitespace-nowrap text-ink-muted">{describe(move.from)}</td>
                        <td className="whitespace-nowrap">
                            <span className="inline-block rounded bg-accent-100 px-3 py-1 text-base font-bold text-accent-700 tabular">
                                {describe(move.to)}
                            </span>
                        </td>
                    </tr>
                ))}
            </Table>
        </Modal>
    );
};

export default SeatMovePopup;
