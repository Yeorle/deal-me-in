import React, { useEffect, useState } from 'react';
import type { Structure } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import Page from '../../ui/Page';
import { summarize } from './structureForm';

const loadStructures = () => window.api.getStructures();

const StructureList: React.FC = () => {
    const { t } = useSettings();
    const structures = useLoad(loadStructures);
    const [structureToDelete, setStructureToDelete] = useState<Structure | null>(null);
    const { error, run, clearError } = useAction();

    // The editor saves in its own window, and every change is announced.
    const { reload } = structures;
    useEffect(() => window.api.onStructuresUpdate(reload), [reload]);

    const handleDelete = async (id: number) => {
        if (await run(() => window.api.deleteStructure(id))) setStructureToDelete(null);
    };

    return (
        <Page
            title={t('structureList.title')}
            actions={
                <Button variant="primary" onClick={() => run(() => window.api.openStructureEditor())}>
                    {t('structureList.createNew')}
                </Button>
            }
        >
            {!structureToDelete && <ErrorBanner message={error} onDismiss={clearError} />}
            {structures.status === 'failed' && <LoadError onRetry={reload} />}
            {structures.status === 'ready' && structures.data.length === 0 && (
                <p className="rounded-lg bg-surface px-6 py-16 text-center text-sm text-ink-muted shadow-card">
                    {t('structureList.none')}
                </p>
            )}
            {structures.status === 'ready' && (
                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {structures.data.map((structure) => (
                        <StructureCard
                            key={structure.id}
                            structure={structure}
                            onEdit={() => run(() => window.api.openStructureEditor(structure.id))}
                            onDelete={() => {
                                clearError();
                                setStructureToDelete(structure);
                            }}
                        />
                    ))}
                </ul>
            )}

            {structureToDelete && (
                <ConfirmationModal
                    onClose={() => {
                        setStructureToDelete(null);
                        clearError();
                    }}
                    onConfirm={() => handleDelete(structureToDelete.id)}
                    title={t('structureList.confirmDeletionTitle', { name: structureToDelete.name })}
                    message={t('structureList.confirmDeletionMessage')}
                    checkboxLabel={t('structureList.confirmDeletionCheckbox')}
                    confirmButtonText={t('common.confirmDelete')}
                    isDestructive
                    error={error}
                />
            )}
        </Page>
    );
};

interface StructureCardProps {
    structure: Structure;
    onEdit: () => void;
    onDelete: () => void;
}

const StructureCard: React.FC<StructureCardProps> = ({ structure, onEdit, onDelete }) => {
    const { t, formatNumber, formatDuration } = useSettings();
    const summary = summarize(structure);
    const blinds = (level?: { smallBlind: number | null; bigBlind: number | null }) =>
        level ? `${formatNumber(level.smallBlind ?? 0)} / ${formatNumber(level.bigBlind ?? 0)}` : '–';
    const rows = [
        { label: t('structureList.startingChips'), value: formatNumber(structure.starting_chips) },
        { label: t('structureList.levels'), value: summary?.levels ?? '–' },
        { label: t('structureList.duration'), value: summary ? formatDuration(summary.minutes * 60) : '–' },
        { label: t('structureList.firstBlinds'), value: blinds(summary?.first) },
        { label: t('structureList.lastBlinds'), value: blinds(summary?.last) },
    ];
    return (
        <li className="flex flex-col rounded-lg bg-surface p-5 shadow-card">
            <h3 className="mb-2 break-words text-lg font-bold tracking-tight">{structure.name}</h3>
            <dl className="mb-4 divide-y divide-line text-sm">
                {rows.map(({ label, value }) => (
                    <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
                        <dt className="text-xs text-ink-muted">{label}</dt>
                        <dd className="whitespace-nowrap font-semibold tabular">{value}</dd>
                    </div>
                ))}
            </dl>
            <div className="mt-auto flex gap-2">
                <Button
                    size="sm"
                    className="flex-1"
                    aria-label={`${t('common.edit')}: ${structure.name}`}
                    onClick={onEdit}
                >
                    {t('common.edit')}
                </Button>
                <Button
                    size="sm"
                    variant="quiet"
                    className="flex-1 hover:!text-danger"
                    aria-label={`${t('common.delete')}: ${structure.name}`}
                    onClick={onDelete}
                >
                    {t('common.delete')}
                </Button>
            </div>
        </li>
    );
};

export default StructureList;
