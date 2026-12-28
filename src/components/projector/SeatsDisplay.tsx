import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ProjectorTheme, Table, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Digits from '../../ui/Digits';
import { CLOCK_COLORS, clockLabel, clockPhase } from '../../utils/clock';
import { formatClock } from '../../utils/format';
import { blindsToShow } from '../../utils/levels';
import { Label } from './Figure';
import Panel from './Panel';
import {
    layOutTables,
    LINE,
    nameWidthOf,
    SEAT_WIDTH,
    SMALLEST_NAME,
    TABLE_PADDING,
    TABLES_GAP,
    TITLE_LINE,
    type SeatsLayout,
} from './seatsLayout';
import { fit, PADDING, size, UNITS_HIGH } from './size';
import { NO_TEXT_EFFECTS, panelOf, type PanelColors } from './theme';

interface SeatsDisplayProps {
    state: TournamentState;
    theme: ProjectorTheme;
}

// Who sits where, for everyone to find their seat. The clock stays, but small.
const SeatsDisplay: React.FC<SeatsDisplayProps> = ({ state, theme }) => {
    const { t } = useSettings();
    // An empty table says nothing, and neither does an empty seat.
    const tables = state.tables
        .map((table) => ({ ...table, seats: table.seats.filter((seat) => seat.player) }))
        .filter((table) => table.seats.length > 0);
    const waiting = state.unassignedPlayers;
    const colors = panelOf(theme);
    const area = useRef<HTMLDivElement>(null);
    const space = useSpace(area);
    const layout = layOutTables(
        tables.map((table) => table.seats.length),
        space.width,
        space.height,
    );

    return (
        <div className="flex h-full flex-col" style={{ padding: size(PADDING), gap: size(TABLES_GAP) }}>
            <ClockBar state={state} theme={theme} />
            <div ref={area} className="flex min-h-0 flex-1 flex-col justify-center">
                {tables.length === 0 ? (
                    <p className="text-center" style={{ fontSize: size(4) }}>
                        {t('projector.notDrawn')}
                    </p>
                ) : (
                    <div
                        className="grid"
                        style={{
                            gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
                            gap: size(TABLES_GAP),
                            fontSize: size(layout.fontSize),
                        }}
                    >
                        {tables.map((table) => (
                            <TableSeats key={table.tableNumber} table={table} colors={colors} layout={layout} />
                        ))}
                    </div>
                )}
            </div>
            {tables.length > 0 && waiting.length > 0 && (
                <p className="line-clamp-2 shrink-0 leading-tight" style={{ fontSize: size(2) }}>
                    {t('projector.waiting', { names: waiting.map((player) => player.name).join(', ') })}
                </p>
            )}
        </div>
    );
};

interface TableSeatsProps {
    table: Table;
    colors: PanelColors;
    layout: SeatsLayout;
}

const TableSeats: React.FC<TableSeatsProps> = ({ table, colors, layout }) => {
    const { t } = useSettings();
    return (
        <Panel colors={colors} className="min-w-0 tracking-tight" style={{ padding: `${TABLE_PADDING}em` }}>
            <h2 className="whitespace-nowrap font-bold" style={{ lineHeight: `${TITLE_LINE}em` }}>
                {t('manage.table')} {table.tableNumber}
            </h2>
            <ul>
                {table.seats.map(({ seatNumber, player }) => (
                    <li key={seatNumber} className="flex items-baseline" style={{ height: `${LINE}em` }}>
                        <span
                            className="shrink-0 font-medium text-[color:var(--proj-soft)]"
                            style={{ width: `${SEAT_WIDTH}em` }}
                        >
                            {seatNumber}
                        </span>
                        <span
                            className="min-w-0 truncate"
                            style={{
                                fontSize: size(
                                    Math.min(
                                        layout.fontSize,
                                        Math.max(
                                            layout.nameWidth / nameWidthOf(player!.name),
                                            SMALLEST_NAME * layout.fontSize,
                                        ),
                                    ),
                                ),
                                // Cut off at the side only: a line is higher than its letters.
                                lineHeight: `calc(${size(layout.fontSize)} * ${LINE})`,
                            }}
                        >
                            {player!.name}
                        </span>
                    </li>
                ))}
            </ul>
        </Panel>
    );
};

// In the colours of the large clock.
const ClockBar: React.FC<SeatsDisplayProps> = ({ state, theme }) => {
    const { t, formatNumber } = useSettings();
    const attention = CLOCK_COLORS[clockPhase(state)];
    const { main } = blindsToShow(state.levels, state.currentLevelIndex);
    const label = clockLabel(state, t);
    const blinds = main && `${formatNumber(main.smallBlind)} / ${formatNumber(main.bigBlind)}`;
    const blindsLabel = t(state.currentLevel?.isBreak ? 'clock.afterBreak' : 'clock.blinds');
    return (
        <Panel
            colors={attention ?? panelOf(theme)}
            className="grid shrink-0 items-center"
            style={{
                gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
                columnGap: size(2),
                padding: `${size(0.9)} ${size(2.4)}`,
                ...(attention && NO_TEXT_EFFECTS),
            }}
        >
            <div className="min-w-0">
                <p className="truncate leading-tight" style={{ fontSize: size(2.1) }}>
                    {state.name}
                </p>
                <Label fontSize={fit(label, 1.9, SIDE)}>{label}</Label>
            </div>
            <div className="leading-none tracking-tight" style={{ fontSize: size(6) }}>
                <Digits>{formatClock(state.timeLeftInLevel)}</Digits>
            </div>
            <div className="min-w-0 text-right">
                {main && blinds && (
                    <>
                        <Label fontSize={1.7}>
                            {main.ante
                                ? t('projector.withAnte', { label: blindsLabel, ante: formatNumber(main.ante) })
                                : blindsLabel}
                        </Label>
                        <p
                            className="whitespace-nowrap leading-tight tracking-tight"
                            style={{ fontSize: size(fit(blinds, 3.2, SIDE)) }}
                        >
                            {blinds}
                        </p>
                    </>
                )}
            </div>
        </Panel>
    );
};

// On each side of the time, even with three digits of minutes.
const SIDE = 33;

// How much room there is for the tables, in the units of size.ts. It depends on the shape of the
// screen, and on whether someone waits.
function useSpace(area: React.RefObject<HTMLDivElement | null>) {
    const [space, setSpace] = useState({ width: 0, height: 0 });
    useLayoutEffect(() => {
        const element = area.current!;
        const measure = () => {
            const screen = element.closest<HTMLElement>('[data-projector]')!;
            const unit = Math.min(screen.clientWidth / 100, screen.clientHeight / UNITS_HIGH);
            if (unit === 0) return;
            setSpace({ width: element.clientWidth / unit, height: element.clientHeight / unit });
        };
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        measure();
        return () => observer.disconnect();
    }, [area]);
    return space;
}

export default SeatsDisplay;
