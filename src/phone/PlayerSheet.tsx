import React, { useState } from 'react';
import type { Offer, Player, PurchaseKind, TournamentState } from '../../shared/types';
import SeatChoice from '../components/control/SeatChoice';
import { useAction } from '../hooks/useAction';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import Notice from '../ui/Notice';
import SectionTitle from '../ui/SectionTitle';
import { bustedPlaces, placeLabel } from '../utils/place';
import { countPurchases } from '../utils/purchases';

interface PlayerSheetProps {
    player: Player;
    state: TournamentState;
    onClose: () => void;
}

// What can be done with a player. There is no second question: the first tap opened this, and
// the undo button takes back the second.
const PlayerSheet: React.FC<PlayerSheetProps> = ({ player, state, onClose }) => {
    const { t } = useSettings();
    const { error, run } = useAction();
    const [isActing, setIsActing] = useState(false);
    const [isMoving, setIsMoving] = useState(false);

    const table = state.tables.find(({ seats }) => seats.some((seat) => seat.player?.id === player.id));
    const seat = table?.seats.find((s) => s.player?.id === player.id);
    const place = bustedPlaces(state).find((busted) => busted.player.id === player.id)?.place;
    const isWaiting = !seat && place === undefined;

    // What the operator saw when this opened. Someone else can bust the player or record the same
    // rebuy meanwhile, and the buttons must not change under the finger.
    const now = { where: seat ? 'seated' : isWaiting ? 'waiting' : 'out', ...countPurchases(state, player.id) };
    const [opened] = useState(now);
    const hasChanged =
        !isActing && (now.where !== opened.where || now.rebuy !== opened.rebuy || now.addOn !== opened.addOn);

    // On failure it stays open and shows the error.
    const act = async (action: () => Promise<unknown>) => {
        if (isActing) return; // two taps are one
        setIsActing(true);
        if (await run(action)) onClose();
        else setIsActing(false);
    };
    const buy = (kind: PurchaseKind) => act(() => window.api.buy(player.id, kind, opened[kind]));

    return (
        <Modal
            title={player.name}
            subtitle={
                table && seat
                    ? t('seatMoves.tableSeat', { table: table.tableNumber, seat: seat.seatNumber })
                    : place !== undefined
                      ? `${t('manage.busted')}, ${placeLabel(place, t)}`
                      : t('seatMoves.unassigned')
            }
            onEscape={onClose}
            error={error}
            footer={
                <Button className="min-h-12 w-full !text-base" onClick={onClose}>
                    {t(hasChanged ? 'common.close' : 'common.cancel')}
                </Button>
            }
        >
            {hasChanged ? (
                <Notice>{t('phone.playerChanged')}</Notice>
            ) : (
                <div className="space-y-3 pt-0.5">
                    {place === undefined ? (
                        <ActionButton
                            isDestructive
                            label={t('manage.bust')}
                            // Someone who only waits may get back the place they had.
                            note={seat && t('phone.placeIfOut', { place: placeLabel(state.playersRemaining, t) })}
                            onClick={() => act(() => window.api.bustPlayer(player.id))}
                        />
                    ) : (
                        <ActionButton
                            label={t('manage.unbust')}
                            note={t('phone.needsSeat')}
                            onClick={() => act(() => window.api.unbustPlayer(player.id))}
                        />
                    )}
                    {!isWaiting && state.rebuy && (
                        <OfferButton
                            label={t('offers.rebuy')}
                            offer={state.rebuy}
                            currency={state.currency}
                            onClick={() => buy('rebuy')}
                        />
                    )}
                    {/* One for each player, and only while they are in. */}
                    {seat && state.addOn && opened.addOn === 0 && (
                        <OfferButton
                            label={t('offers.addOn')}
                            offer={state.addOn}
                            currency={state.currency}
                            onClick={() => buy('addOn')}
                        />
                    )}
                    {seat && !isMoving && (
                        <ActionButton label={t('manage.moveTitle')} onClick={() => setIsMoving(true)} />
                    )}
                    {(isMoving || (isWaiting && state.tables.length > 0)) && (
                        <section className="pt-2">
                            <SectionTitle>
                                {isWaiting ? t('manage.seatTitle', { name: player.name }) : t('manage.moveTitle')}
                            </SectionTitle>
                            <SeatChoice
                                tables={state.tables}
                                onPick={(tableNumber, seatNumber) =>
                                    act(() => window.api.seatPlayer(player.id, tableNumber, seatNumber))
                                }
                            />
                        </section>
                    )}
                </div>
            )}
        </Modal>
    );
};

interface ActionButtonProps {
    label: string;
    note?: string;
    warning?: string; // below, when it is unusual but possible
    isDestructive?: boolean;
    onClick: () => void;
}

const ActionButton: React.FC<ActionButtonProps> = ({ label, note, warning, isDestructive = false, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        className={`block min-h-[60px] w-full rounded-[14px] px-4 py-2 text-left shadow-raised ${
            isDestructive
                ? 'bg-danger text-white active:brightness-90'
                : 'bg-surface-raised text-ink active:bg-line-soft'
        }`}
    >
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-[17px] font-bold leading-6">{label}</span>
            {note && <span className={`text-sm ${isDestructive ? '' : 'text-ink-muted'}`}>{note}</span>}
        </span>
        {warning && <span className="block text-xs text-ink-muted">{warning}</span>}
    </button>
);

interface OfferButtonProps {
    label: string;
    offer: Offer & { isOpen: boolean };
    currency?: string;
    onClick: () => void;
}

const OfferButton: React.FC<OfferButtonProps> = ({ label, offer, currency, onClick }) => {
    const { t, formatMoney, formatNumber } = useSettings();
    return (
        <ActionButton
            label={label}
            note={t('offers.whatFor', {
                price: formatMoney(offer.price, currency),
                chips: formatNumber(offer.chips),
            })}
            warning={offer.isOpen ? undefined : t('offers.closed', { n: offer.lastLevel ?? 0 })}
            onClick={onClick}
        />
    );
};

export default PlayerSheet;
