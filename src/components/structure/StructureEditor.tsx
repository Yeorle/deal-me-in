import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ConfirmationModal from '../../ui/ConfirmationModal';
import Field from '../../ui/Field';
import { inputClass } from '../../ui/inputClass';
import LoadError from '../../ui/LoadError';
import NumberInput from '../../ui/NumberInput';
import Page from '../../ui/Page';
import LevelsEditor from './LevelsEditor';
import { EMPTY_FORM, findProblem, isSameStructure, type StructureForm, toForm, toStructure } from './structureForm';

// Lives in a window of its own. The address says which structure it shows; without an id it
// is a new one.
const StructureEditor: React.FC = () => {
    const { search } = useLocation();
    const id = Number(new URLSearchParams(search).get('id')) || null;
    const load = useCallback(async (): Promise<Loaded> => {
        const structure = id === null ? undefined : await window.api.getStructure(id);
        // Reading the levels can fail as well, and must not look like an empty structure.
        return structure
            ? { id, initialForm: toForm(structure), isMissing: false }
            : { id: null, initialForm: EMPTY_FORM, isMissing: id !== null };
    }, [id]);
    const loaded = useLoad(load);
    const show = useShowStructure();

    // Once a structure is open, Editor listens instead: it asks about unsaved changes first.
    const { status, reload } = loaded;
    useEffect(() => {
        if (status === 'ready') return undefined;
        return window.api.onOpenStructure((requested) => (requested === id ? reload() : show(requested)));
    }, [status, reload, show, id]);

    if (loaded.status === 'loading') return null;
    if (loaded.status === 'failed') {
        return (
            <div className="p-6">
                <LoadError onRetry={loaded.reload} />
            </div>
        );
    }
    // The key makes it start over for every address, also for "new" after "new".
    return <Editor key={search} {...loaded.data} />;
};

// Goes to another structure, or to a new one for null.
function useShowStructure() {
    const navigate = useNavigate();
    return useCallback(
        (id: number | null) => {
            // `n` makes the address different every time.
            const query = id === null ? '' : `id=${id}&`;
            void navigate(`/structure-editor?${query}n=${Date.now()}`, { replace: true });
        },
        [navigate],
    );
}

interface Loaded {
    id: number | null; // null for a structure that is not in the database yet
    initialForm: StructureForm;
    isMissing: boolean; // it was deleted before the window opened
}

// What to do once unsaved changes are out of the way.
type Leave = { to: 'close' } | { to: 'structure'; id: number | null };

type Notice = { isError: boolean; text: string };

const Editor: React.FC<Loaded> = ({ id: initialId, initialForm, isMissing }) => {
    const { t } = useSettings();
    const show = useShowStructure();
    const [id, setId] = useState(initialId);
    const [form, setForm] = useState(initialForm);
    const [savedForm, setSavedForm] = useState(initialForm);
    const [notice, setNotice] = useState<Notice | null>(() =>
        isMissing ? { isError: true, text: t('editor.notFound') } : null,
    );
    const [isSaving, setIsSaving] = useState(false);
    // Set while the operator is asked whether to discard unsaved changes.
    const [pendingLeave, setPendingLeave] = useState<Leave | null>(null);
    const mayUnload = useRef(false);
    const isDirty = !isSameStructure(form, savedForm);

    const change = (patch: Partial<StructureForm>) => {
        setForm((previous) => ({ ...previous, ...patch }));
        setNotice(null);
    };

    const leave = (target: Leave) => {
        setPendingLeave(null);
        if (target.to === 'close') {
            mayUnload.current = true;
            window.close();
        } else {
            show(target.id);
        }
    };

    const requestLeave = (target: Leave) => {
        if (target.to === 'structure' && target.id !== null && target.id === id) return; // already open
        if (isDirty) setPendingLeave(target);
        else leave(target);
    };

    // Opening a structure from the list while this window is open.
    useEffect(() => window.api.onOpenStructure((requested) => requestLeave({ to: 'structure', id: requested })));

    // Quitting the app must ask as well, before it closes the other windows.
    useEffect(() => {
        const report = (hasChanges: boolean) =>
            window.api
                .setEditorHasUnsavedChanges(hasChanges)
                .catch((e) => console.error('Failed to report unsaved changes', e));
        void report(isDirty);
        return () => void report(false);
    }, [isDirty]);

    // Closing the window with its own button.
    useEffect(() => {
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!isDirty || mayUnload.current) return;
            e.preventDefault();
            setPendingLeave({ to: 'close' });
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);

    const save = async (): Promise<boolean> => {
        if (isSaving) return false;
        const problem = findProblem(form);
        if (problem) {
            setNotice({ isError: true, text: t(problem.key, { n: problem.n ?? '' }) });
            return false;
        }
        setIsSaving(true);
        setNotice(null);
        try {
            const data = toStructure(form);
            if (id === null) {
                setId(await window.api.saveStructure(data)); // saving again changes this one
            } else if (!(await window.api.updateStructure({ ...data, id }))) {
                setId(null);
                setNotice({ isError: true, text: t('editor.deletedMeanwhile') });
                return false;
            }
            setSavedForm(form);
            setNotice({ isError: false, text: t('editor.savedAlert') });
            return true;
        } catch (error) {
            console.error('Failed to save structure:', error);
            setNotice({ isError: true, text: t('editor.saveFailedAlert') });
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const title = t(id === null ? 'editor.newTitle' : 'editor.editTitle');
    return (
        <div className="flex h-full flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto">
                <Page title={title} width="medium">
                    <div className="mb-6 grid grid-cols-2 gap-4">
                        <Field label={t('editor.structureName')} required>
                            {(fieldId) => (
                                <input
                                    id={fieldId}
                                    type="text"
                                    value={form.name}
                                    onChange={(e) => change({ name: e.target.value })}
                                    className={inputClass}
                                    placeholder={t('editor.structureNamePlaceholder')}
                                />
                            )}
                        </Field>
                        <Field label={t('editor.startingChips')}>
                            {(fieldId) => (
                                <NumberInput
                                    id={fieldId}
                                    min={1}
                                    value={form.startingChips}
                                    onChange={(startingChips) => change({ startingChips })}
                                />
                            )}
                        </Field>
                    </div>
                    <LevelsEditor levels={form.levels} onChange={(levels) => change({ levels })} />
                </Page>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-line bg-surface px-6 py-3">
                <span
                    role="status"
                    className={`min-w-0 text-xs font-medium ${notice?.isError ? 'text-danger' : 'text-success'}`}
                >
                    {notice?.text}
                </span>
                <div className="flex shrink-0 gap-2">
                    <Button onClick={() => requestLeave({ to: 'close' })}>{t('common.close')}</Button>
                    <Button onClick={save} disabled={isSaving}>
                        {t('common.save')}
                    </Button>
                    <Button
                        variant="primary"
                        disabled={isSaving}
                        onClick={async () => {
                            if (await save()) leave({ to: 'close' });
                        }}
                    >
                        {t('editor.saveAndClose')}
                    </Button>
                </div>
            </div>

            {pendingLeave && (
                <ConfirmationModal
                    onClose={() => setPendingLeave(null)}
                    onConfirm={() => leave(pendingLeave)}
                    title={t('editor.discardTitle')}
                    message={t('editor.discardMessage', { name: form.name || title })}
                    confirmButtonText={t('editor.discard')}
                    isDestructive
                />
            )}
        </div>
    );
};

export default StructureEditor;
