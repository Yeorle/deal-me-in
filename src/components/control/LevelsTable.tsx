import React from 'react';
import type { Level } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Table from '../../ui/Table';
import { levelNumber } from '../../utils/levels';

const LevelsTable: React.FC<{ levels: Level[]; currentIndex: number }> = ({ levels, currentIndex }) => {
    const { t } = useSettings();
    return (
        <Table
            columns={[
                { label: t('editor.colNumber'), align: 'center', className: 'w-12' },
                { label: t('editor.colBlinds') },
                { label: t('editor.colAnte'), className: 'w-24' },
                { label: t('editor.colDuration'), className: 'w-28' },
            ]}
        >
            {levels.map((level, i) => {
                const isCurrent = i === currentIndex;
                const color = isCurrent ? 'bg-accent text-white' : level.isBreak ? 'bg-surface-raised' : '';
                return (
                    <tr key={i} aria-current={isCurrent || undefined} className={`tabular ${color}`}>
                        <td className="text-center">{level.isBreak ? '' : levelNumber(levels, i)}</td>
                        <td>{level.isBreak ? t('editor.breakTime') : `${level.smallBlind} / ${level.bigBlind}`}</td>
                        <td>{level.isBreak ? '–' : (level.ante ?? 0)}</td>
                        <td>
                            {Math.round(level.duration / 60)} {t('editor.minutesShort')}
                        </td>
                    </tr>
                );
            })}
        </Table>
    );
};

export default LevelsTable;
