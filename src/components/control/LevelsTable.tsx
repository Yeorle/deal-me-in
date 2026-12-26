import React from 'react';
import type { Level } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Table from '../../ui/Table';
import { levelNumber } from '../../utils/levels';

const LevelsTable: React.FC<{ levels: Level[]; currentIndex: number }> = ({ levels, currentIndex }) => {
    const { t, formatNumber } = useSettings();
    return (
        <Table
            columns={[
                { label: t('projector.level'), className: 'w-28' },
                { label: t('editor.colBlinds') },
                { label: t('editor.colAnte'), className: 'w-1/4' },
                { label: t('editor.colDuration'), align: 'right', className: 'w-28' },
            ]}
        >
            {levels.map((level, i) => {
                const isCurrent = i === currentIndex;
                const color = isCurrent
                    ? 'bg-panel font-semibold text-white'
                    : level.isBreak
                      ? 'bg-surface-sunken'
                      : '';
                return (
                    <tr key={i} aria-current={isCurrent || undefined} className={`tabular ${color}`}>
                        <td>{level.isBreak ? '' : levelNumber(levels, i)}</td>
                        <td className={level.isBreak ? 'font-semibold' : ''}>
                            {level.isBreak
                                ? t('editor.breakTime')
                                : `${formatNumber(level.smallBlind)} / ${formatNumber(level.bigBlind)}`}
                        </td>
                        <td>{level.isBreak ? '–' : formatNumber(level.ante ?? 0)}</td>
                        <td className="text-right">
                            {Math.round(level.duration / 60)} {t('editor.minutesShort')}
                        </td>
                    </tr>
                );
            })}
        </Table>
    );
};

export default LevelsTable;
