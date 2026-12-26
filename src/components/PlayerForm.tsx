import React, { useState } from 'react';
import type { PlayerForm as PlayerFormData, PlayerRecord } from '../../shared/types';
import { useAction } from '../hooks/useAction';
import { usePickedPhoto } from '../hooks/usePickedPhoto';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import Field from '../ui/Field';
import FilePicker from '../ui/FilePicker';
import { inputClass } from '../ui/inputClass';

interface PlayerFormProps {
    // The player to change, or undefined to add one.
    player?: PlayerRecord;
    onSave: (form: PlayerFormData) => Promise<unknown>;
}

const toFields = (player?: PlayerRecord) => ({
    name: player?.name ?? '',
    nickname: player?.nickname ?? '',
    email: player?.email ?? '',
});

// Adds a player or changes one. Afterwards the form is empty again, or says that it saved.
const PlayerForm: React.FC<PlayerFormProps> = ({ player, onSave }) => {
    const { t } = useSettings();
    const [fields, setFields] = useState(() => toFields(player));
    const photo = usePickedPhoto();
    const { error, run, clearError } = useAction();
    const [isSaving, setIsSaving] = useState(false);
    const [isNameMissing, setIsNameMissing] = useState(false);
    const [isSaved, setIsSaved] = useState(false);

    const change = (patch: Partial<typeof fields>) => {
        setFields({ ...fields, ...patch });
        setIsSaved(false);
        setIsNameMissing(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;
        if (!fields.name.trim()) {
            setIsNameMissing(true);
            return;
        }
        setIsSaving(true);
        // If it fails, everything that was typed stays.
        if (await run(() => onSave({ ...fields, photoPath: photo.path }))) {
            photo.clear();
            if (player) setIsSaved(true);
            else setFields(toFields());
        }
        setIsSaving(false);
    };

    return (
        <form onSubmit={handleSubmit} className="rounded border border-line bg-surface p-5">
            <h3 className="mb-4 text-sm font-medium text-ink">
                {t(player ? 'profile.editInfo' : 'players.addNewPlayer')}
            </h3>
            <ErrorBanner message={error} onDismiss={clearError} />
            <div className={player ? 'space-y-3' : 'grid grid-cols-1 gap-3 md:grid-cols-3'}>
                <Field label={t('players.name')} required>
                    {(id) => (
                        <input
                            id={id}
                            type="text"
                            aria-invalid={isNameMissing}
                            value={fields.name}
                            onChange={(e) => change({ name: e.target.value })}
                            className={inputClass}
                        />
                    )}
                </Field>
                <Field label={t('players.nickname')}>
                    {(id) => (
                        <input
                            id={id}
                            type="text"
                            value={fields.nickname}
                            onChange={(e) => change({ nickname: e.target.value })}
                            className={inputClass}
                        />
                    )}
                </Field>
                <Field label={t('players.email')}>
                    {(id) => (
                        <input
                            id={id}
                            type="email"
                            value={fields.email}
                            onChange={(e) => change({ email: e.target.value })}
                            className={inputClass}
                        />
                    )}
                </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
                <Avatar
                    name={player?.name}
                    photoPath={player?.photo_path}
                    url={photo.url}
                    className={player ? 'h-16 w-16 text-xl' : 'h-9 w-9'}
                />
                <FilePicker
                    label={t('players.choosePhoto')}
                    accept="image/*"
                    onPick={(file) => {
                        photo.pick(file);
                        setIsSaved(false);
                    }}
                />
                {photo.url && (
                    <Button size="sm" variant="quiet" onClick={photo.clear}>
                        {t('players.clearPhoto')}
                    </Button>
                )}
                <div className="ml-auto flex items-center gap-3">
                    <span role="status" className="text-xs">
                        {isNameMissing && <span className="text-danger">{t('players.validationName')}</span>}
                        {isSaved && <span className="text-success">{t('profile.saved')}</span>}
                    </span>
                    <Button type="submit" variant="primary" disabled={isSaving}>
                        {t(player ? 'common.save' : 'players.addPlayer')}
                    </Button>
                </div>
            </div>
        </form>
    );
};

export default PlayerForm;
