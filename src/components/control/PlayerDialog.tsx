import React from 'react';
import type { Player, TournamentState } from '../../../shared/types';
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
}

// What can be done with someone who has a seat, apart from busting them.
const PlayerDialog: React.FC<PlayerDialogProps> = ({ player, state, error, onClose, onMove }) => {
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
            <SectionTitle>{t('manage.moveTitle')}</SectionTitle>
            <SeatChoice tables={state.tables} onPick={onMove} />
        </Modal>
    );
};

export default PlayerDialog;
