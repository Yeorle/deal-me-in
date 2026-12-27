import React, { useId, useRef, useState } from 'react';
import type { ProjectorTheme, TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useFocusRescue } from '../../hooks/useFocusRescue';
import { ALL_KEYS, isChosen, reset, type ProjectorDesign } from '../../i18n/projectorDesign';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Card from '../../ui/Card';
import Choice from '../../ui/Choice';
import ConfirmationModal from '../../ui/ConfirmationModal';
import ErrorBanner from '../../ui/ErrorBanner';
import FilePicker from '../../ui/FilePicker';
import Page from '../../ui/Page';
import Toggle from '../../ui/Toggle';
import { clockLabel } from '../../utils/clock';
import { mediaUrl } from '../../utils/media';
import LiveDisplay from './LiveDisplay';
import ProjectorScreen from './ProjectorScreen';
import { logoOf } from './theme';

const ProjectorDesigner: React.FC = () => {
    const { t, projector, projectorDesign, updateProjectorTheme } = useSettings();
    const [isConfirming, setIsConfirming] = useState(false);
    const preview = useRef<HTMLDivElement>(null);
    const rescueFocus = useFocusRescue(preview);
    const { error, run, clearError } = useAction();

    const update = (patch: ProjectorDesign) => void run(() => updateProjectorTheme(patch));

    const pickImage = (file: File, toPatch: (path: string) => ProjectorDesign) =>
        void run(async () => {
            const path = await window.api.importProjectorImage(window.api.getPathForFile(file));
            await updateProjectorTheme(toPatch(path));
        });

    // At the right of the title of a card, while anything in it was changed.
    const resetButton = (title: string, keys: (keyof ProjectorTheme)[]) => (
        <ResetButton title={title} isNeeded={isChosen(projectorDesign, keys)} onReset={() => update(reset(keys))} />
    );

    return (
        <Page
            title={t('projectorDesigner.title')}
            width="narrow"
            actions={
                <Button disabled={!isChosen(projectorDesign, ALL_KEYS)} onClick={() => setIsConfirming(true)}>
                    {t('projectorDesigner.resetAll')}
                </Button>
            }
        >
            <ErrorBanner message={error} onDismiss={clearError} />

            <div ref={preview} tabIndex={-1} className="[outline-style:none]">
                <Card title={t('projectorDesigner.preview')} description={t('projectorDesigner.previewDesc')}>
                    <Preview theme={projector} />
                </Card>
            </div>

            <Card
                title={t('projectorDesigner.background')}
                description={t('projectorDesigner.backgroundDesc')}
                control={resetButton(t('projectorDesigner.background'), [
                    'backgroundType',
                    'backgroundColor',
                    'backgroundImage',
                ])}
            >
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
                            note={
                                projectorDesign.backgroundColor === undefined
                                    ? t('projectorDesigner.followsAccent')
                                    : undefined
                            }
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

            <Card
                title={t('projectorDesigner.textColor')}
                description={t('projectorDesigner.textColorDesc')}
                control={resetButton(t('projectorDesigner.textColor'), ['textColor'])}
            >
                <ColorInput
                    label={t('projectorDesigner.textColor')}
                    value={projector.textColor}
                    note={
                        projectorDesign.textColor === undefined ? t('projectorDesigner.followsBackground') : undefined
                    }
                    onChange={(textColor) => update({ textColor })}
                />
            </Card>

            <Card
                title={t('projectorDesigner.logo')}
                description={t('projectorDesigner.logoDesc')}
                control={resetButton(t('projectorDesigner.logo'), ['logoPath'])}
            >
                <div className="flex items-center gap-4">
                    <img
                        src={logoOf(projector)}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded border border-line bg-surface-sunken object-contain"
                    />
                    <FilePicker
                        label={t('common.chooseImage')}
                        accept="image/*"
                        onPick={(file) => pickImage(file, (path) => ({ logoPath: path }))}
                    />
                </div>
            </Card>

            <Card
                title={t('projectorDesigner.textShadow')}
                description={t('projectorDesigner.textShadowDesc')}
                control={
                    <div className="flex items-center gap-4">
                        {resetButton(t('projectorDesigner.textShadow'), [
                            'textShadow',
                            'textShadowColor',
                            'textShadowBlur',
                        ])}
                        <Toggle
                            label={t('projectorDesigner.textShadow')}
                            checked={projector.textShadow}
                            onChange={(textShadow) => update({ textShadow })}
                        />
                    </div>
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
                    <div className="flex items-center gap-4">
                        {resetButton(t('projectorDesigner.textOutline'), [
                            'textOutline',
                            'textOutlineColor',
                            'textOutlineWidth',
                        ])}
                        <Toggle
                            label={t('projectorDesigner.textOutline')}
                            checked={projector.textOutline}
                            onChange={(textOutline) => update({ textOutline })}
                        />
                    </div>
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
            {isConfirming && (
                <ConfirmationModal
                    onClose={() => setIsConfirming(false)}
                    onConfirm={() => {
                        setIsConfirming(false);
                        update(reset(ALL_KEYS));
                        rescueFocus(); // the button that opened this is disabled now
                    }}
                    title={t('projectorDesigner.resetAllTitle')}
                    message={t('projectorDesigner.resetAllMessage')}
                    confirmButtonText={t('projectorDesigner.resetAll')}
                />
            )}
        </Page>
    );
};

interface ResetButtonProps {
    title: string; // of what it resets
    isNeeded: boolean;
    onReset: () => void;
}

const ResetButton: React.FC<ResetButtonProps> = ({ title, isNeeded, onReset }) => {
    const { t } = useSettings();
    const place = useRef<HTMLDivElement>(null);
    const rescueFocus = useFocusRescue(place);
    return (
        <div ref={place} tabIndex={-1} className="-my-1.5 shrink-0 last:-mr-3 [outline-style:none]">
            {isNeeded && (
                <Button
                    size="sm"
                    variant="quiet"
                    aria-label={`${t('projectorDesigner.reset')}: ${title}`}
                    onClick={() => {
                        onReset();
                        rescueFocus(); // with nothing to reset, the button goes away
                    }}
                >
                    {t('projectorDesigner.reset')}
                </Button>
            )}
        </div>
    );
};

interface ColorInputProps {
    label: string;
    value: string;
    note?: string;
    onChange: (color: string) => void;
}

const ColorInput: React.FC<ColorInputProps> = ({ label, value, note, onChange }) => (
    <label className="flex items-center gap-3 text-sm text-ink-muted">
        <input
            type="color"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-14 cursor-pointer rounded border border-line-field bg-surface p-0.5"
        />
        <span className="tabular">{value}</span>
        {note && <span className="text-xs">{note}</span>}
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
