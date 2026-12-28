import React, { useEffect, useState } from 'react';
import type { SeatLocation, SeatMove, SeatMoveReason } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import Table from '../../ui/Table';
import { withoutMoves } from '../../utils/moves';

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

    useEffect(() => {
        const unsubscribe = [
            window.api.onSeatMoves((newMoves) => {
                // Nobody has to move: the operator just chose that seat, or undid the draw.
                if (newMoves.every((move) => move.reason === 'manual' || move.to.kind === 'unassigned')) return;
                // Moves can arrive before the previous ones have been read.
                setMoves((previous) => [...previous, ...newMoves]);
            }),
            // Announced by someone at the computer or with a phone, so nobody else has to.
            window.api.onSeatMovesRead((read) => setMoves((previous) => withoutMoves(previous, read))),
        ];
        return () => unsubscribe.forEach((stop) => stop());
    }, []);

    if (moves.length === 0) return null;

    const describe = (location: SeatLocation) =>
        location.kind === 'unassigned'
            ? t('seatMoves.unassigned')
            : t('seatMoves.tableSeat', { table: location.tableNumber, seat: location.seatNumber });
    // Here it closes in any case.
    const close = () => {
        setMoves([]);
        window.api.markSeatMovesRead(moves).catch((e) => console.error('Failed to close it elsewhere', e));
    };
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
                    { label: t('seatMoves.player'), className: 'max-sm:!pl-0' },
                    { label: t('seatMoves.from'), className: 'max-sm:hidden' },
                    { label: t('seatMoves.to'), className: 'max-sm:!pr-0 max-sm:text-right' },
                ]}
            >
                {moves.map((move, i) => (
                    <tr key={i}>
                        {/* Read aloud, so the names are never cut off. */}
                        <td className="break-words text-base font-semibold max-sm:!pl-0 max-sm:!pr-2">
                            {move.playerName}
                            {/* A phone has no room for a column of its own. */}
                            <span className="block text-sm font-normal text-ink-muted sm:hidden">
                                {describe(move.from)}
                            </span>
                        </td>
                        <td className="whitespace-nowrap text-ink-muted max-sm:hidden">{describe(move.from)}</td>
                        <td className="whitespace-nowrap max-sm:!px-0 max-sm:text-right">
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
