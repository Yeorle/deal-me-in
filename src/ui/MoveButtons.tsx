import React from 'react';
import { useSettings } from '../i18n/useSettings';
import Button from './Button';

interface MoveButtonsProps {
    name: string; // of what is moved
    isFirst: boolean;
    isLast: boolean;
    disabled?: boolean;
    onMove: (by: -1 | 1) => void;
}

// Changes the order without dragging.
const MoveButtons: React.FC<MoveButtonsProps> = ({ name, isFirst, isLast, disabled, onMove }) => {
    const { t } = useSettings();

    const move = (by: -1 | 1) => (e: React.MouseEvent<HTMLButtonElement>) => {
        const pressed = e.currentTarget;
        const other = by < 0 ? pressed.nextElementSibling : pressed.previousElementSibling;
        onMove(by);
        // At the end of the list the button is disabled and loses the focus.
        requestAnimationFrame(() => {
            if (pressed.disabled && other instanceof HTMLElement) other.focus();
        });
    };

    return (
        <>
            <Button
                size="sm"
                variant="quiet"
                aria-label={`${t('common.moveUp')}: ${name}`}
                disabled={disabled || isFirst}
                onClick={move(-1)}
            >
                ↑
            </Button>
            <Button
                size="sm"
                variant="quiet"
                aria-label={`${t('common.moveDown')}: ${name}`}
                disabled={disabled || isLast}
                onClick={move(1)}
            >
                ↓
            </Button>
        </>
    );
};

export default MoveButtons;
