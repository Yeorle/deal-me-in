import React, { useRef, useState } from 'react';
import type { PlayerForm as PlayerFormData, PlayerRecord } from '../../shared/types';
import { useAction } from '../hooks/useAction';
import { useFocusRescue } from '../hooks/useFocusRescue';
import { usePickedPhoto } from '../hooks/usePickedPhoto';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import Field from '../ui/Field';
import FilePicker from '../ui/FilePicker';
import { inputClass } from '../ui/inputClass';
import SectionTitle from '../ui/SectionTitle';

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
    const pickButton = useRef<HTMLButtonElement>(null);
    const rescueFocus = useFocusRescue(pickButton);
    const { error, run, clearError } = useAction();
    const reading = useAction('players.photoUnreadable');
    const [isSaving, setIsSaving] = useState(false);
    const [isNameMissing, setIsNameMissing] = useState(false);
    const [isSaved, setIsSaved] = useState(false);

    const isRemoved = photo.value === null;
    // Undoes what was chosen, or removes the stored photo.
    const photoButton = photo.url
        ? { label: t('players.clearPhoto'), action: photo.clear }
        : isRemoved
          ? { label: t('players.keepPhoto'), action: photo.clear }
          : player?.photo_path && { label: t('players.removePhoto'), action: photo.remove };

    const change = (patch: Partial<typeof fields>) => {
        setFields({ ...fields, ...patch });
        setIsSaved(false);
        setIsNameMissing(false);
    };

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (isSaving || photo.isReading) return;
        if (!fields.name.trim()) {
            setIsNameMissing(true);
            return;
        }
        setIsSaving(true);
        reading.clearError();
        // If it fails, everything that was typed stays.
        if (await run(() => onSave({ ...fields, photo: photo.value }))) {
            photo.clear();
            if (player) setIsSaved(true);
            else setFields(toFields());
        }
        setIsSaving(false);
    };

    return (
        <form
            onSubmit={handleSubmit}
            aria-label={player ? undefined : t('players.addNewPlayer')}
            className={`rounded-lg bg-surface shadow-card ${player ? 'p-5' : 'px-4 py-3.5'}`}
        >
            {player && <SectionTitle className="mb-4">{t('profile.editInfo')}</SectionTitle>}
            <ErrorBanner message={error} onDismiss={clearError} />
            <ErrorBanner message={reading.error} onDismiss={reading.clearError} />
            {/* In one line when there is room, and beside the tournaments of a player below each other. */}
            <div className={`flex flex-wrap items-end gap-x-3 gap-y-4 ${player ? 'lg:flex-col lg:items-stretch' : ''}`}>
                <div
                    className={`grid flex-[999_1_30rem] grid-cols-3 gap-3 ${player ? 'lg:basis-auto lg:grid-cols-1' : ''}`}
                >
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
                <div className="flex min-h-11 flex-auto flex-wrap items-center gap-3">
                    <Avatar
                        name={player?.name}
                        photoPath={isRemoved ? null : player?.photo_path}
                        url={photo.url}
                        className="h-9 w-9 text-xs"
                    />
                    <FilePicker
                        buttonRef={pickButton}
                        label={t('players.choosePhoto')}
                        accept="image/*"
                        onPick={(file) => {
                            void reading.run(() => photo.pick(file));
                            setIsSaved(false);
                        }}
                    />
                    {/* One button, so that the keyboard stays on it when its meaning changes. */}
                    {photoButton && (
                        <Button
                            size="sm"
                            variant="quiet"
                            onClick={() => {
                                photoButton.action();
                                setIsSaved(false);
                                rescueFocus(); // without a photo to go back to, the button goes away
                            }}
                        >
                            {photoButton.label}
                        </Button>
                    )}
                    <Button type="submit" variant="primary" className="ml-auto" disabled={isSaving || photo.isReading}>
                        {t(player ? 'common.save' : 'players.addPlayer')}
                    </Button>
                </div>
            </div>
            <div role="status" className="text-xs">
                {isNameMissing && <p className="mt-2 text-danger">{t('players.validationName')}</p>}
                {isRemoved && <p className="mt-2 text-ink-muted">{t('players.photoRemovedOnSave')}</p>}
                {isSaved && <p className="mt-2 text-right text-success">{t('profile.saved')}</p>}
            </div>
        </form>
    );
};

export default PlayerForm;
