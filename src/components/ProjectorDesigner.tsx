import React, { useId } from 'react';
import type { ProjectorTheme } from '../../shared/types';
import { useAction } from '../hooks/useAction';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Choice from '../ui/Choice';
import ErrorBanner from '../ui/ErrorBanner';
import FilePicker from '../ui/FilePicker';
import Page from '../ui/Page';
import Toggle from '../ui/Toggle';
import { DEFAULT_LOGO, mediaUrl } from '../utils/media';

const ProjectorDesigner: React.FC = () => {
    const { t, projector, updateProjectorTheme } = useSettings();
    const { error, run, clearError } = useAction();

    const update = (patch: Partial<ProjectorTheme>) => void run(() => updateProjectorTheme(patch));

    const pickImage = (file: File, toPatch: (path: string) => Partial<ProjectorTheme>) =>
        void run(async () => {
            const path = await window.api.importProjectorImage(window.api.getPathForFile(file));
            await updateProjectorTheme(toPatch(path));
        });

    return (
        <Page title={t('projectorDesigner.title')} width="narrow">
            <ErrorBanner message={error} onDismiss={clearError} />

            <Card title={t('projectorDesigner.background')} description={t('projectorDesigner.backgroundDesc')}>
                <Choice
                    label={t('projectorDesigner.background')}
                    options={[
                        { value: 'color', label: t('projectorDesigner.typeColor') },
                        { value: 'image', label: t('projectorDesigner.typeImage') },
                    ]}
                    value={projector.backgroundType}
                    onChange={(backgroundType) => update({ backgroundType })}
                />
                <div className="mt-4 flex items-center gap-4">
                    {projector.backgroundType === 'color' ? (
                        <ColorInput
                            label={t('projectorDesigner.backgroundColor')}
                            value={projector.backgroundColor}
                            onChange={(backgroundColor) => update({ backgroundColor })}
                        />
                    ) : (
                        <>
                            {projector.backgroundImage && (
                                <img
                                    src={mediaUrl(projector.backgroundImage)}
                                    alt=""
                                    className="h-12 w-20 shrink-0 rounded border border-line object-cover"
                                />
                            )}
                            <FilePicker
                                label={t('common.chooseImage')}
                                accept="image/*"
                                onPick={(file) =>
                                    pickImage(file, (path) => ({ backgroundImage: path, backgroundType: 'image' }))
                                }
                            />
                        </>
                    )}
                </div>
            </Card>

            <Card title={t('projectorDesigner.textColor')} description={t('projectorDesigner.textColorDesc')}>
                <ColorInput
                    label={t('projectorDesigner.textColor')}
                    value={projector.textColor}
                    onChange={(textColor) => update({ textColor })}
                />
            </Card>

            <Card title={t('projectorDesigner.logo')} description={t('projectorDesigner.logoDesc')}>
                <div className="flex items-center gap-4">
                    <img
                        src={projector.logoPath ? mediaUrl(projector.logoPath) : DEFAULT_LOGO}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded border border-line bg-surface-sunken object-contain"
                    />
                    <FilePicker
                        label={t('common.chooseImage')}
                        accept="image/*"
                        onPick={(file) => pickImage(file, (path) => ({ logoPath: path }))}
                    />
                    {projector.logoPath && (
                        <Button size="sm" variant="quiet" onClick={() => update({ logoPath: null })}>
                            {t('projectorDesigner.resetLogo')}
                        </Button>
                    )}
                </div>
            </Card>

            <Card
                title={t('projectorDesigner.textShadow')}
                description={t('projectorDesigner.textShadowDesc')}
                control={
                    <Toggle
                        label={t('projectorDesigner.textShadow')}
                        checked={projector.textShadow}
                        onChange={(textShadow) => update({ textShadow })}
                    />
                }
            >
                {projector.textShadow && (
                    <EffectControls
                        color={projector.textShadowColor}
                        onColor={(textShadowColor) => update({ textShadowColor })}
                        sizeLabel={t('projectorDesigner.strength')}
                        size={projector.textShadowBlur}
                        max={40}
                        step={1}
                        onSize={(textShadowBlur) => update({ textShadowBlur })}
                    />
                )}
            </Card>

            <Card
                title={t('projectorDesigner.textOutline')}
                description={t('projectorDesigner.textOutlineDesc')}
                control={
                    <Toggle
                        label={t('projectorDesigner.textOutline')}
                        checked={projector.textOutline}
                        onChange={(textOutline) => update({ textOutline })}
                    />
                }
            >
                {projector.textOutline && (
                    <EffectControls
                        color={projector.textOutlineColor}
                        onColor={(textOutlineColor) => update({ textOutlineColor })}
                        sizeLabel={t('projectorDesigner.width')}
                        size={projector.textOutlineWidth}
                        max={10}
                        step={0.5}
                        onSize={(textOutlineWidth) => update({ textOutlineWidth })}
                    />
                )}
            </Card>

            <Card title={t('projectorDesigner.preview')} description={t('projectorDesigner.previewDesc')}>
                <Preview theme={projector} />
            </Card>
        </Page>
    );
};

interface ColorInputProps {
    label: string;
    value: string;
    onChange: (color: string) => void;
}

const ColorInput: React.FC<ColorInputProps> = ({ label, value, onChange }) => (
    <label className="flex items-center gap-3 text-sm text-ink-muted">
        <input
            type="color"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-14 cursor-pointer rounded border border-line-field bg-surface p-0.5"
        />
        <span className="uppercase tabular">{value}</span>
    </label>
);

interface EffectControlsProps {
    color: string;
    onColor: (color: string) => void;
    sizeLabel: string;
    size: number;
    max: number;
    step: number;
    onSize: (size: number) => void;
}

const EffectControls: React.FC<EffectControlsProps> = ({ color, onColor, sizeLabel, size, max, step, onSize }) => {
    const { t } = useSettings();
    const id = useId();
    return (
        <div className="flex flex-wrap items-center gap-6">
            <ColorInput label={t('projectorDesigner.color')} value={color} onChange={onColor} />
            <div className="min-w-[12rem] flex-1">
                <label htmlFor={id} className="mb-1.5 block text-xs text-ink-muted">
                    {sizeLabel}: {size} px
                </label>
                <input
                    id={id}
                    type="range"
                    min={0}
                    max={max}
                    step={step}
                    value={size}
                    onChange={(e) => onSize(Number(e.target.value))}
                    className="w-full cursor-pointer accent-accent"
                />
            </div>
        </div>
    );
};

const Preview: React.FC<{ theme: ProjectorTheme }> = ({ theme }) => {
    const { t } = useSettings();
    const isImage = theme.backgroundType === 'image' && theme.backgroundImage;
    const background = isImage
        ? `center / cover no-repeat url("${mediaUrl(theme.backgroundImage!)}")`
        : theme.backgroundColor;
    const text: React.CSSProperties = {
        ...(theme.textShadow && { textShadow: `0 0 ${theme.textShadowBlur}px ${theme.textShadowColor}` }),
        ...(theme.textOutline && {
            WebkitTextStroke: `${theme.textOutlineWidth}px ${theme.textOutlineColor}`,
            paintOrder: 'stroke fill',
        }),
    };
    const muted = { ...text, color: `color-mix(in srgb, ${theme.textColor} 60%, transparent)` };

    return (
        <div
            className="flex aspect-video w-full items-center justify-between rounded border border-line px-8"
            style={{ background, color: theme.textColor }}
        >
            <img
                src={theme.logoPath ? mediaUrl(theme.logoPath) : DEFAULT_LOGO}
                alt=""
                className="h-16 w-16 object-contain"
            />
            <div className="flex flex-col items-center">
                <div className="mb-1 text-xs uppercase tracking-[0.25em]" style={muted}>
                    {t('projector.level')} 4
                </div>
                <div className="text-5xl font-medium leading-none tabular" style={text}>
                    12:34
                </div>
                <div className="mt-2 text-xs uppercase tracking-[0.25em]" style={muted}>
                    {t('projector.smallBlind')} 100 / 200
                </div>
            </div>
            <div className="h-16 w-16" />
        </div>
    );
};

export default ProjectorDesigner;
