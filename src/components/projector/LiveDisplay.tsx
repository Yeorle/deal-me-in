import React from 'react';
import type { ProjectorTheme, TournamentState } from '../../../shared/types';
import { accentPalettes } from '../../i18n/accents';
import { useSettings } from '../../i18n/useSettings';
import { contrastRatio } from '../../utils/contrast';
import { formatClock, formatHMS } from '../../utils/format';
import { levelNumber, nextBlinds } from '../../utils/levels';
import { DEFAULT_LOGO, mediaUrl } from '../../utils/media';
import Figure, { Label } from './Figure';
import PrizeList from './PrizeList';
import { size } from './size';
import { useWallClock } from './useWallClock';

interface DisplayProps {
    state: TournamentState;
    theme: ProjectorTheme;
}

const COLUMN = { padding: `${size(1.5)} ${size(1.2)}` };
const FAINT_BORDER = { borderColor: 'var(--proj-ink-faint)' };

const LiveDisplay: React.FC<DisplayProps> = ({ state, theme }) => (
    <div
        className="grid h-full"
        // Without a row size the row grows with the prize list and pushes the rest off the screen.
        style={{ gridTemplateColumns: '20% 60% 20%', gridTemplateRows: 'minmax(0, 1fr)' }}
    >
        <Times state={state} theme={theme} />
        <CurrentLevel state={state} theme={theme} />
        <PrizesAndPlayers state={state} />
    </div>
);

const Times: React.FC<DisplayProps> = ({ state, theme }) => {
    const { t } = useSettings();
    const time = useWallClock();
    const untilBreak = state.timeUntilNextBreak ?? null;
    return (
        <aside className="flex min-h-0 flex-col items-center justify-around text-center" style={COLUMN}>
            <img
                src={theme.logoPath ? mediaUrl(theme.logoPath) : DEFAULT_LOGO}
                alt=""
                className="aspect-square min-h-0 object-contain"
                style={{ width: size(16) }}
            />
            <Figure label={t('projector.time')}>{time}</Figure>
            <Figure label={t('projector.totalTime')}>{formatHMS(state.elapsedTime)}</Figure>
            <Figure label={t('projector.nextBreak')}>
                {untilBreak === null ? '–' : untilBreak === 0 ? t('projector.onBreak') : formatHMS(untilBreak)}
            </Figure>
        </aside>
    );
};

const CurrentLevel: React.FC<DisplayProps> = ({ state, theme }) => {
    const { t, accentColor } = useSettings();
    const level = state.currentLevel;
    const next = nextBlinds(state.levels, state.currentLevelIndex);
    const name = state.name ?? '';

    const isLastMinute = !state.isPaused && state.timeLeftInLevel > 0 && state.timeLeftInLevel < 60;
    // The accent colour draws attention to the last minute, but only where it can be read.
    // Over an image that is unknown, so keep the text colour the operator chose.
    const isAccentReadable =
        theme.backgroundType === 'color' && contrastRatio(accentPalettes[accentColor][500], theme.backgroundColor) >= 3;

    return (
        <section className="flex min-h-0 flex-col items-center border-x" style={{ ...COLUMN, ...FAINT_BORDER }}>
            <h1
                className="line-clamp-2 w-full shrink-0 break-words text-center font-medium leading-tight tracking-tight"
                style={{ fontSize: size(name.length > 30 ? 2.2 : 3.5) }}
            >
                {name}
            </h1>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
                <Label fontSize={3}>
                    {level?.isBreak
                        ? t('projector.break')
                        : `${t('projector.level')} ${levelNumber(state.levels, state.currentLevelIndex)}`}
                </Label>
                <div
                    className={`font-medium leading-none tracking-tight tabular ${isLastMinute ? 'countdown-pulse' : ''} ${isLastMinute && isAccentReadable ? 'text-accent' : ''}`}
                    style={{ fontSize: size(14), marginBottom: size(1.2) }}
                >
                    {formatClock(state.timeLeftInLevel)}
                </div>

                {/* A break has no blinds. */}
                {level && !level.isBreak && (
                    <>
                        <div className="flex" style={{ gap: size(3) }}>
                            <Figure label={t('projector.smallBlind')} labelSize={2} valueSize={5}>
                                {level.smallBlind}
                            </Figure>
                            <Figure label={t('projector.bigBlind')} labelSize={2} valueSize={5}>
                                {level.bigBlind}
                            </Figure>
                        </div>
                        <Ante label={t('projector.ante')} amount={level.ante} fontSize={2} />
                    </>
                )}

                <div className="flex flex-col items-center" style={{ marginTop: size(1.2) }}>
                    {!next && !level?.isBreak && <Label fontSize={2}>{t('projector.lastLevel')}</Label>}
                    {next && (
                        <>
                            {state.nextLevel?.isBreak && <Label fontSize={1.5}>{t('projector.breakNext')}</Label>}
                            <div className="flex" style={{ gap: size(3) }}>
                                <Figure label={t('projector.nextSb')} labelSize={1.25} valueSize={3} isMuted>
                                    {next.smallBlind}
                                </Figure>
                                <Figure label={t('projector.nextBb')} labelSize={1.25} valueSize={3} isMuted>
                                    {next.bigBlind}
                                </Figure>
                            </div>
                            <Ante label={t('projector.nextAnte')} amount={next.ante} fontSize={1.25} />
                        </>
                    )}
                </div>
            </div>
        </section>
    );
};

const Ante: React.FC<{ label: string; amount?: number; fontSize: number }> = ({ label, amount, fontSize }) =>
    amount ? (
        <div
            className="text-[color:var(--proj-ink-muted)] tabular"
            style={{ fontSize: size(fontSize), marginTop: size(0.4) }}
        >
            {label}: {amount}
        </div>
    ) : null;

const PrizesAndPlayers: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t, formatNumber } = useSettings();
    const { playersRemaining, totalEntries, startingChips = 0 } = state;
    const averageStack = playersRemaining > 0 ? Math.round((totalEntries * startingChips) / playersRemaining) : 0;
    return (
        <aside
            className="grid min-h-0 text-center"
            style={{ ...COLUMN, gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)' }}
        >
            <div
                className="flex min-h-0 flex-col items-center justify-center overflow-hidden border-b"
                style={FAINT_BORDER}
            >
                <Label fontSize={1.5}>{t('projector.prizeDistribution')}</Label>
                <PrizeList prizes={state.prizes} currency={state.currency} />
            </div>
            <div className="flex flex-col items-center justify-around" style={{ paddingTop: size(1) }}>
                <Figure label={t('projector.players')}>
                    {playersRemaining} <span className="text-[color:var(--proj-ink-faint)]">/</span> {totalEntries}
                </Figure>
                <Figure label={t('projector.avgStack')}>{averageStack > 0 ? formatNumber(averageStack) : '–'}</Figure>
            </div>
        </aside>
    );
};

export default LiveDisplay;
