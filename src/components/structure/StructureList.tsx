import React, { useEffect, useState } from 'react';
import type { Level, Structure } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import Page from '../../ui/Page';

const loadStructures = () => window.api.getStructures();

function countLevels(structure: Structure): number | string {
    try {
        return (JSON.parse(structure.data) as Level[]).filter((level) => !level.isBreak).length;
    } catch {
        return '–';
    }
}

const StructureList: React.FC = () => {
    const { t, language } = useSettings();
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
                <p className="rounded border border-line bg-surface py-16 text-center text-sm text-ink-muted">
                    {t('structureList.none')}
                </p>
            )}
            {structures.status === 'ready' && (
                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {structures.data.map((structure) => (
                        <li key={structure.id} className="flex flex-col rounded border border-line bg-surface p-5">
                            <h3 className="mb-3 break-words text-base font-semibold text-ink">{structure.name}</h3>
                            <dl className="mb-5 grid grid-cols-[1fr_auto] gap-1 text-sm">
                                <dt className="text-ink-muted">{t('structureList.startingChips')}</dt>
                                <dd className="text-right tabular">
                                    {structure.starting_chips.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US')}
                                </dd>
                                <dt className="text-ink-muted">{t('structureList.levels')}</dt>
                                <dd className="text-right tabular">{countLevels(structure)}</dd>
                            </dl>
                            <div className="mt-auto flex gap-2 border-t border-line pt-4">
                                <Button
                                    size="sm"
                                    className="flex-1"
                                    onClick={() => run(() => window.api.openStructureEditor(structure.id))}
                                >
                                    {t('common.edit')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="danger"
                                    className="flex-1"
                                    onClick={() => {
                                        clearError();
                                        setStructureToDelete(structure);
                                    }}
                                >
                                    {t('common.delete')}
                                </Button>
                            </div>
                        </li>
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

export default StructureList;
