import React from 'react';
import type { Level, ProjectorTheme, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Digits from '../../ui/Digits';
import { CLOCK_COLORS, clockLabel, clockPhase } from '../../utils/clock';
import { formatClock, formatHMS } from '../../utils/format';
import { blindsToShow, levelNumber } from '../../utils/levels';
import Figure, { Label } from './Figure';
import Logo from './Logo';
import Panel from './Panel';
import PrizeList from './PrizeList';
import { fit, GAP, PADDING, PANEL_WIDTH, SIDE_WIDTH, size, widthOf } from './size';
import { NO_TEXT_EFFECTS, panelOf } from './theme';
import { useWallClock } from './useWallClock';

interface DisplayProps {
    state: TournamentState;
    theme: ProjectorTheme;
}

const COLUMNS = [SIDE_WIDTH, PANEL_WIDTH, SIDE_WIDTH].map((width) => `minmax(0, ${width}fr)`).join(' ');

const LiveDisplay: React.FC<DisplayProps> = ({ state, theme }) => (
    <div
        className="grid h-full"
        style={{
            gridTemplateColumns: COLUMNS,
            // Without a row size the row grows with the prize list and pushes the rest off the screen.
            gridTemplateRows: 'minmax(0, 1fr)',
            columnGap: size(GAP),
            padding: size(PADDING),
        }}
    >
        <Times state={state} theme={theme} />
        <CurrentLevel state={state} theme={theme} />
        <PrizesAndPlayers state={state} theme={theme} />
    </div>
);

const Times: React.FC<DisplayProps> = ({ state, theme }) => {
    const { t } = useSettings();
    const time = useWallClock();
    const untilBreak = state.timeUntilNextBreak ?? null;
    return (
        <aside className="flex min-h-0 flex-col justify-between">
            <Logo theme={theme} height={14.5} className="object-left" />
            <Figure label={t('projector.time')} valueSize={TIME_SIZE}>
                {time}
            </Figure>
            <Time label={t('projector.totalTime')}>{formatHMS(state.elapsedTime)}</Time>
            {untilBreak ? (
                <Time label={t('projector.nextBreak')}>{formatHMS(untilBreak)}</Time>
            ) : (
                <Figure label={t('projector.nextBreak')} valueSize={TIME_SIZE}>
                    {untilBreak === null ? '–' : t('projector.onBreak')}
                </Figure>
            )}
        </aside>
    );
};

const TIME_SIZE = 4;

const Time: React.FC<{ label: string; children: string }> = ({ label, children }) => (
    <Figure label={label} valueSize={fit(children, TIME_SIZE, SIDE_WIDTH)}>
        <Digits>{children}</Digits>
    </Figure>
);

const PANEL_PADDING = 3.3;
const TEXT_WIDTH = PANEL_WIDTH - 2 * PANEL_PADDING;

const CurrentLevel: React.FC<DisplayProps> = ({ state, theme }) => {
    const { t } = useSettings();
    const { name = '', levels, currentLevelIndex, timeLeftInLevel } = state;
    const level = state.currentLevel;
    const phase = clockPhase(state);
    const attention = CLOCK_COLORS[phase];
    // Players know that the clock runs: they see it.
    const label =
        phase === 'running'
            ? `${t('projector.level')} ${levelNumber(levels, currentLevelIndex)}`
            : clockLabel(state, t);
    const nameSize = fit(name, 2.7, TEXT_WIDTH);

    return (
        <Panel
            colors={attention ?? panelOf(theme)}
            className="flex min-h-0 flex-col justify-between"
            style={{ padding: `${size(2.2)} ${size(PANEL_PADDING)}`, ...(attention && NO_TEXT_EFFECTS) }}
        >
            <h1
                className="line-clamp-2 shrink-0 break-words text-center leading-tight tracking-tight"
                // On two lines when it would be too small on one.
                style={{ fontSize: size(Math.max(nameSize, 2.1)) }}
            >
                {name}
            </h1>
            <div>
                <div
                    className="whitespace-nowrap text-center font-bold leading-tight text-[color:var(--proj-soft)]"
                    style={{ fontSize: size(fit(label, 3.1, TEXT_WIDTH)) }}
                >
                    {label}
                </div>
                <Clock time={formatClock(timeLeftInLevel)} isPulsing={phase === 'lastMinute'} />
                <Progress part={level?.duration ? 1 - timeLeftInLevel / level.duration : 0} />
            </div>
            <BlindsRow state={state} />
        </Panel>
    );
};

const Clock: React.FC<{ time: string; isPulsing: boolean }> = ({ time, isPulsing }) => {
    // Nothing on the screen matters more, so it may use a little of the padding.
    const fontSize = fit(time, 22, TEXT_WIDTH + 1.6);
    return (
        <div
            className={`flex justify-center leading-none tracking-tight ${isPulsing ? 'countdown-pulse' : ''}`}
            // Where the screen is less high, the rest needs the room.
            style={{ fontSize: `min(${size(fontSize)}, 31cqh)` }}
        >
            <Digits>{time}</Digits>
        </div>
    );
};

const Progress: React.FC<{ part: number }> = ({ part }) => (
    <div
        className="overflow-hidden rounded-full bg-[color:var(--proj-track)]"
        style={{ height: size(1), marginTop: size(0.9) }}
    >
        <div
            className="h-full rounded-full bg-[color:var(--proj-soft)]"
            style={{ width: `${Math.min(1, Math.max(0, part)) * 100}%` }}
        />
    </div>
);

// The blinds now and next, or during a break those that follow it.
const BlindsRow: React.FC<{ state: TournamentState }> = ({ state: { levels, currentLevelIndex, currentLevel } }) => {
    const { t } = useSettings();
    const { main, following } = blindsToShow(levels, currentLevelIndex);
    const isBreak = !!currentLevel?.isBreak;
    const isBreakNext = !isBreak && !!levels[currentLevelIndex + 1]?.isBreak;
    return (
        <div
            // Long amounts need a line each. There is always room for two lines, or the clock would
            // jump when the blinds reach four digits.
            className="flex flex-wrap content-end items-end justify-between"
            style={{ columnGap: size(2), rowGap: size(0.6), minHeight: size(15.6) }}
        >
            {main && <Blinds label={t(isBreak ? 'clock.afterBreak' : 'clock.blinds')} level={main} fontSize={6} />}
            {following && (
                <Blinds
                    label={t(isBreak ? 'clock.then' : isBreakNext ? 'clock.afterBreak' : 'clock.next')}
                    level={following}
                    fontSize={3.1}
                />
            )}
            {main && !following && <Label fontSize={2}>{t('clock.lastLevel')}</Label>}
        </div>
    );
};

const Blinds: React.FC<{ label: string; level: Level; fontSize: number }> = ({ label, level, fontSize }) => {
    const { t, formatNumber } = useSettings();
    const blinds = `${formatNumber(level.smallBlind)} / ${formatNumber(level.bigBlind)}`;
    return (
        <Figure
            label={level.ante ? t('projector.withAnte', { label, ante: formatNumber(level.ante) }) : label}
            labelSize={2}
            valueSize={fit(blinds, fontSize, TEXT_WIDTH)}
        >
            {blinds}
        </Figure>
    );
};

const PrizesAndPlayers: React.FC<DisplayProps> = ({ state, theme }) => {
    const { t, tn, formatNumber } = useSettings();
    const { playersRemaining, totalEntries, totalChips } = state;
    const averageStack = playersRemaining > 0 ? Math.round(totalChips / playersRemaining) : 0;
    const average = averageStack > 0 ? formatNumber(averageStack) : '–';
    const entries = t('projector.ofEntries', { n: totalEntries });
    const rebuys = state.purchases.filter((purchase) => purchase.kind === 'rebuy').length;
    const players = [t('projector.players'), rebuys > 0 && tn(rebuys, 'offers.rebuyCount', 'offers.rebuysCount')]
        .filter(Boolean)
        .join(', ');
    const playersScale = Math.min(1, SIDE_WIDTH / (widthOf(`${playersRemaining} `) * 6.2 + widthOf(entries) * 2.5));
    return (
        <aside className="flex min-h-0 flex-col justify-between">
            <PrizeList prizes={state.prizes} currency={state.currency} colors={panelOf(theme)} />
            <Figure label={players} valueSize={6.2 * playersScale}>
                {playersRemaining}{' '}
                <span className="font-medium tracking-tight" style={{ fontSize: size(2.5 * playersScale) }}>
                    {entries}
                </span>
            </Figure>
            <Figure label={t('projector.avgStack')} valueSize={fit(average, 4.8, SIDE_WIDTH)}>
                {average}
            </Figure>
        </aside>
    );
};

export default LiveDisplay;
