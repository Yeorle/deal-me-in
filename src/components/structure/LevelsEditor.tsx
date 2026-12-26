import React, { useState } from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import { cellInputClass } from '../../ui/inputClass';
import NumberInput from '../../ui/NumberInput';
import SectionTitle from '../../ui/SectionTitle';
import Table from '../../ui/Table';
import { levelNumber } from '../../utils/levels';
import { addBreak, addLevel, type EditorLevel, isFieldValid, type LevelField, moveLevel } from './structureForm';

// Without the little arrows: they take the place that large blinds need.
const levelInputClass = `${cellInputClass} [&::-webkit-inner-spin-button]:appearance-none`;

interface LevelsEditorProps {
    levels: EditorLevel[];
    onChange: (levels: EditorLevel[]) => void;
}

const LevelsEditor: React.FC<LevelsEditorProps> = ({ levels, onChange }) => {
    const { t } = useSettings();
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

    return (
        <section>
            <SectionTitle>{t('editor.structureLevels')}</SectionTitle>
            <Table
                columns={[
                    { label: t('editor.colNumber'), align: 'center', className: 'w-16 !px-2' },
                    { label: t('editor.colBlinds'), className: '!px-2' },
                    { label: t('editor.colAnte'), className: 'w-[120px] !px-2' },
                    { label: t('editor.colDuration'), className: 'w-28 !px-2' },
                    { label: t('common.actions'), align: 'right', className: 'w-44' },
                ]}
                empty={t('editor.startByAdding')}
            >
                {levels.map((level, i) => (
                    <LevelRow
                        key={level.key}
                        level={level}
                        number={levelNumber(levels, i)}
                        isFirst={i === 0}
                        isLast={i === levels.length - 1}
                        isDragged={draggedIndex === i}
                        onChange={(patch) => onChange(levels.map((l) => (l === level ? { ...l, ...patch } : l)))}
                        onMove={(by) => onChange(moveLevel(levels, i, i + by))}
                        onRemove={() => onChange(levels.filter((l) => l !== level))}
                        onDragStart={() => setDraggedIndex(i)}
                        onDragEnd={() => setDraggedIndex(null)}
                        onDrop={() => {
                            if (draggedIndex !== null) onChange(moveLevel(levels, draggedIndex, i));
                            setDraggedIndex(null);
                        }}
                    />
                ))}
            </Table>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => onChange(addLevel(levels))}>{t('editor.addLevel')}</Button>
                <Button onClick={() => onChange(addBreak(levels))}>{t('editor.addBreak')}</Button>
            </div>
        </section>
    );
};

interface LevelRowProps {
    level: EditorLevel;
    number: number;
    isFirst: boolean;
    isLast: boolean;
    isDragged: boolean;
    onChange: (patch: Partial<EditorLevel>) => void;
    onMove: (by: -1 | 1) => void;
    onRemove: () => void;
    onDragStart: () => void;
    onDragEnd: () => void;
    onDrop: () => void;
}

const LevelRow: React.FC<LevelRowProps> = ({
    level,
    number,
    isFirst,
    isLast,
    isDragged,
    onChange,
    onMove,
    onRemove,
    onDragStart,
    onDragEnd,
    onDrop,
}) => {
    const { t } = useSettings();
    const name = level.isBreak ? t('editor.breakTime') : `${t('projector.level')} ${number}`;
    const input = (field: LevelField, label: string) => (
        <NumberInput
            aria-label={`${name}: ${label}`}
            aria-invalid={!isFieldValid(level, field)}
            min={0}
            className={levelInputClass}
            value={level[field]}
            onChange={(value) => onChange({ [field]: value })}
        />
    );

    return (
        <tr
            onDragOver={(e) => e.preventDefault()} // allows the drop
            onDrop={(e) => {
                e.preventDefault();
                onDrop();
            }}
            className={`[&>td]:!px-2 [&>td]:!py-2 ${level.isBreak ? 'bg-surface-sunken' : ''} ${isDragged ? 'opacity-50' : ''}`}
        >
            <td className="text-center text-ink-muted tabular">
                {/* Only the handle can be dragged, or text in the fields could not be selected. */}
                <span
                    draggable
                    onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', name);
                        e.dataTransfer.setDragImage(e.currentTarget.closest('tr')!, 20, 20);
                        onDragStart();
                    }}
                    onDragEnd={onDragEnd}
                    title={t('editor.drag')}
                    className="flex cursor-move items-center justify-center gap-2 py-1"
                >
                    <span aria-hidden>⠿</span>
                    <span className="w-5">{level.isBreak ? '' : number}</span>
                </span>
            </td>
            {level.isBreak ? (
                <td colSpan={2} className="font-semibold">
                    {name}
                </td>
            ) : (
                <>
                    <td>
                        <div className="flex items-center gap-1.5">
                            {input('smallBlind', t('projector.smallBlind'))}
                            <span className="text-ink-muted">/</span>
                            {input('bigBlind', t('projector.bigBlind'))}
                        </div>
                    </td>
                    <td>{input('ante', t('editor.colAnte'))}</td>
                </>
            )}
            <td>
                <div className="flex items-center gap-2">
                    {input('duration', t('editor.colDuration'))}
                    <span className="text-xs text-ink-muted">{t('editor.minutesShort')}</span>
                </div>
            </td>
            <td className="whitespace-nowrap text-right">
                <Button
                    size="sm"
                    variant="quiet"
                    title={t('common.moveUp')}
                    aria-label={`${t('common.moveUp')}: ${name}`}
                    disabled={isFirst}
                    onClick={() => onMove(-1)}
                >
                    ↑
                </Button>
                <Button
                    size="sm"
                    variant="quiet"
                    title={t('common.moveDown')}
                    aria-label={`${t('common.moveDown')}: ${name}`}
                    disabled={isLast}
                    onClick={() => onMove(1)}
                >
                    ↓
                </Button>
                <Button
                    size="sm"
                    variant="quiet"
                    className="-mr-3 hover:!text-danger"
                    aria-label={`${t('editor.removeLevel')}: ${name}`}
                    onClick={onRemove}
                >
                    {t('editor.removeLevel')}
                </Button>
            </td>
        </tr>
    );
};

export default LevelsEditor;
