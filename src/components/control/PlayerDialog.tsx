import React, { useId } from 'react';
import type { Player, PurchaseKind, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import SectionTitle from '../../ui/SectionTitle';
import { bustedPlaces, placeLabel } from '../../utils/place';
import SeatChoice from './SeatChoice';

interface PlayerDialogProps {
    player: Player;
    state: TournamentState;
    error: string | null;
    onClose: () => void;
    onMove: (tableNumber: number, seatNumber: number) => void;
    onBuy: (kind: PurchaseKind) => void;
    onRemove: (kind: PurchaseKind) => void;
}

// What can be done with someone who plays or is out, apart from busting them and bringing them
// back.
const PlayerDialog: React.FC<PlayerDialogProps> = ({ player, state, error, onClose, onMove, onBuy, onRemove }) => {
    const { t } = useSettings();
    const table = state.tables.find(({ seats }) => seats.some((seat) => seat.player?.id === player.id));
    const seat = table?.seats.find((seat) => seat.player?.id === player.id);
    const place = bustedPlaces(state).find((busted) => busted.player.id === player.id)?.place;
    return (
        <Modal
            title={player.name}
            subtitle={
                table && seat
                    ? t('seatMoves.tableSeat', { table: table.tableNumber, seat: seat.seatNumber })
                    : place !== undefined
                      ? `${t('manage.busted')}, ${placeLabel(place, t)}`
                      : undefined
            }
            onEscape={onClose}
            error={error}
            footer={<Button onClick={onClose}>{t('common.close')}</Button>}
        >
            <div className="space-y-6">
                <Purchases player={player} isOut={!!place} state={state} onBuy={onBuy} onRemove={onRemove} />
                {seat && (
                    <section>
                        <SectionTitle>{t('manage.moveTitle')}</SectionTitle>
                        <SeatChoice tables={state.tables} onPick={onMove} />
                    </section>
                )}
            </div>
        </Modal>
    );
};

type PurchasesProps = Pick<PlayerDialogProps, 'player' | 'state' | 'onBuy' | 'onRemove'> & { isOut: boolean };

const Purchases: React.FC<PurchasesProps> = ({ player, isOut, state, onBuy, onRemove }) => {
    const { t, tn, formatMoney, formatNumber } = useSettings();
    const id = useId();
    const count = (kind: PurchaseKind) =>
        state.purchases.filter((purchase) => purchase.playerId === player.id && purchase.kind === kind).length;
    const rebuys = count('rebuy');
    const addOns = count('addOn');
    const rows = [
        {
            kind: 'rebuy',
            offer: state.rebuy,
            label: t('offers.rebuy'),
            bought: rebuys > 0 && tn(rebuys, 'offers.rebuyCount', 'offers.rebuysCount'),
            canBuy: true,
        },
        {
            kind: 'addOn',
            offer: isOut ? null : state.addOn, // only for those who are still in
            label: t('offers.addOn'),
            bought: addOns > 0 && tn(addOns, 'offers.addOnCount', 'offers.addOnsCount'),
            canBuy: addOns === 0,
        },
        // What was bought stays here when it is not offered anymore: it may be a mistake.
    ].filter(({ offer, bought }) => offer || bought) as {
        kind: PurchaseKind;
        offer: TournamentState['rebuy'];
        label: string;
        bought: string | false;
        canBuy: boolean;
    }[];
    if (rows.length === 0) return null;
    return (
        <section>
            <SectionTitle>
                {t(
                    rows.length > 1
                        ? 'offers.rebuysAndAddOns'
                        : rows[0].kind === 'rebuy'
                          ? 'offers.rebuys'
                          : 'offers.addOns',
                )}
            </SectionTitle>
            <ul className="divide-y divide-line">
                {rows.map(({ kind, offer, label, bought, canBuy }) => (
                    <li key={kind} className="py-2 first:pt-0 last:pb-0">
                        {offer && (
                            <div className="flex items-center justify-between gap-4">
                                <div className="text-sm text-ink-soft">
                                    {t('offers.whatFor', {
                                        price: formatMoney(offer.price, state.currency),
                                        chips: formatNumber(offer.chips),
                                    })}
                                    {(!canBuy || !offer.isOpen) && (
                                        <p id={`${id}-${kind}`} className="text-xs text-ink-muted">
                                            {canBuy
                                                ? t('offers.closed', { n: offer.lastLevel ?? 0 })
                                                : t('offers.taken')}
                                        </p>
                                    )}
                                </div>
                                <Button
                                    className="shrink-0"
                                    aria-describedby={!canBuy || !offer.isOpen ? `${id}-${kind}` : undefined}
                                    disabled={!canBuy}
                                    onClick={() => onBuy(kind)}
                                >
                                    {label}
                                </Button>
                            </div>
                        )}
                        {bought && (
                            <div className="flex items-center justify-between gap-4 text-sm font-semibold">
                                {bought}
                                <Button
                                    size="sm"
                                    variant="quietDanger"
                                    aria-label={`${t('offers.remove')}: ${label}`}
                                    title={t('offers.removeTitle')}
                                    onClick={() => onRemove(kind)}
                                >
                                    {t('offers.remove')}
                                </Button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default PlayerDialog;
