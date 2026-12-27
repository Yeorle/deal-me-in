import React from 'react';
import type { Player, PurchaseKind, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import SectionTitle from '../../ui/SectionTitle';
import SeatChoice from './SeatChoice';

interface PlayerDialogProps {
    player: Player;
    state: TournamentState;
    error: string | null;
    onClose: () => void;
    onMove: (tableNumber: number, seatNumber: number) => void;
    onBuy: (kind: PurchaseKind) => void;
}

// What can be done with someone who has a seat, apart from busting them.
const PlayerDialog: React.FC<PlayerDialogProps> = ({ player, state, error, onClose, onMove, onBuy }) => {
    const { t } = useSettings();
    const table = state.tables.find(({ seats }) => seats.some((seat) => seat.player?.id === player.id));
    const seat = table?.seats.find((seat) => seat.player?.id === player.id);
    return (
        <Modal
            title={player.name}
            subtitle={table && seat && t('seatMoves.tableSeat', { table: table.tableNumber, seat: seat.seatNumber })}
            onEscape={onClose}
            error={error}
            footer={<Button onClick={onClose}>{t('common.close')}</Button>}
        >
            <div className="space-y-6">
                {(state.rebuy || state.addOn) && <Purchases player={player} state={state} onBuy={onBuy} />}
                <section>
                    <SectionTitle>{t('manage.moveTitle')}</SectionTitle>
                    <SeatChoice tables={state.tables} onPick={onMove} />
                </section>
            </div>
        </Modal>
    );
};

const Purchases: React.FC<Pick<PlayerDialogProps, 'player' | 'state' | 'onBuy'>> = ({ player, state, onBuy }) => {
    const { t, tn, formatMoney, formatNumber } = useSettings();
    const count = (kind: PurchaseKind) =>
        state.purchases.filter((purchase) => purchase.playerId === player.id && purchase.kind === kind).length;
    const rebuys = count('rebuy');
    const addOns = count('addOn');
    const offers = [
        { kind: 'rebuy', offer: state.rebuy, label: t('offers.rebuy'), isTaken: false },
        { kind: 'addOn', offer: state.addOn, label: t('offers.addOn'), isTaken: addOns > 0 },
    ] as const;
    return (
        <section>
            <SectionTitle
                aside={[
                    rebuys > 0 && tn(rebuys, 'offers.rebuyCount', 'offers.rebuysCount'),
                    addOns > 0 && tn(addOns, 'offers.addOnCount', 'offers.addOnsCount'),
                ]
                    .filter(Boolean)
                    .join(', ')}
            >
                {t('offers.rebuysAndAddOns')}
            </SectionTitle>
            <ul className="space-y-2">
                {offers.map(
                    ({ kind, offer, label, isTaken }) =>
                        offer && (
                            <li key={kind} className="flex items-center justify-between gap-4">
                                <div className="text-sm text-ink-soft">
                                    {t('offers.whatFor', {
                                        price: formatMoney(offer.price, state.currency),
                                        chips: formatNumber(offer.chips),
                                    })}
                                    {!offer.isOpen && (
                                        <p className="text-xs text-ink-muted">
                                            {t('offers.closed', { n: offer.lastLevel ?? 0 })}
                                        </p>
                                    )}
                                </div>
                                <Button disabled={isTaken} onClick={() => onBuy(kind)}>
                                    {label}
                                </Button>
                            </li>
                        ),
                )}
            </ul>
        </section>
    );
};

export default PlayerDialog;
