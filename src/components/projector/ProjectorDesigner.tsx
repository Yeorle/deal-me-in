import React, { useId } from 'react';
import type { ProjectorTheme, TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Card from '../../ui/Card';
import Choice from '../../ui/Choice';
import ErrorBanner from '../../ui/ErrorBanner';
import FilePicker from '../../ui/FilePicker';
import Page from '../../ui/Page';
import Toggle from '../../ui/Toggle';
import { clockLabel } from '../../utils/clock';
import { DEFAULT_LOGO, mediaUrl } from '../../utils/media';
import LiveDisplay from './LiveDisplay';
import ProjectorScreen from './ProjectorScreen';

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

            <Card title={t('projectorDesigner.preview')} description={t('projectorDesigner.previewDesc')}>
                <Preview theme={projector} />
            </Card>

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
        <span className="tabular">{value}</span>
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
                    {sizeLabel} ({size} px)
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

// What the projector shows, only smaller.
const Preview: React.FC<{ theme: ProjectorTheme }> = ({ theme }) => {
    const { t } = useSettings();
    const state = { ...EXAMPLE, name: t('projectorDesigner.exampleName') };
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {[state, { ...state, timeLeftInLevel: 42 }].map((state) => (
                <figure key={state.timeLeftInLevel}>
                    <div aria-hidden className="aspect-video overflow-hidden rounded shadow-raised">
                        <ProjectorScreen theme={theme}>
                            <LiveDisplay state={state} theme={theme} />
                        </ProjectorScreen>
                    </div>
                    <figcaption className="mt-2 text-xs text-ink-muted">{clockLabel(state, t)}</figcaption>
                </figure>
            ))}
        </div>
    );
};

const LEVELS = [50, 100, 200, 300].map((smallBlind) => ({
    smallBlind,
    bigBlind: smallBlind * 2,
    ante: smallBlind / 4,
    duration: 1200,
}));

const EXAMPLE: TournamentState = {
    isActive: true,
    isPaused: false,
    currentLevelIndex: 2,
    currentLevel: LEVELS[2],
    levels: LEVELS,
    timeLeftInLevel: 754,
    timeUntilNextBreak: 1954,
    elapsedTime: 2846,
    playersRemaining: 14,
    totalEntries: 18,
    startingChips: 10000,
    prizes: [180, 108, 72].map((amount, i) => ({ place: i + 1, amount })),
    tables: [],
    unassignedPlayers: [],
    bustedPlayers: [],
    totalPaid: 0,
    totalChips: 180_000,
    rebuy: null,
    addOn: null,
    purchases: [],
    lateEntry: { lastLevel: null, isOpen: true },
    saveFailed: false,
};

export default ProjectorDesigner;
