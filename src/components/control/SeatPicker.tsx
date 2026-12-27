import React from 'react';
import type { Table } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import SeatChoice from './SeatChoice';

interface SeatPickerProps {
    playerName: string;
    tables: Table[];
    error: string | null;
    onClose: () => void;
    onPick: (tableNumber: number, seatNumber: number) => void;
}

// For a player who is waiting. There is always a free seat: a table opens for whoever would
// not have one.
const SeatPicker: React.FC<SeatPickerProps> = ({ playerName, tables, error, onClose, onPick }) => {
    const { t } = useSettings();
    return (
        <Modal
            title={t('manage.seatTitle', { name: playerName })}
            onEscape={onClose}
            error={error}
            footer={<Button onClick={onClose}>{t('common.cancel')}</Button>}
        >
            <SeatChoice tables={tables} onPick={onPick} />
        </Modal>
    );
};

export default SeatPicker;
