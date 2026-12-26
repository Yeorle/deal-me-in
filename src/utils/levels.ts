import { Level } from '../../shared/types';

// The number players know a level by. Breaks do not count: "Level 2, break, Level 3".
export function levelNumber(levels: { duration: unknown; isBreak?: boolean }[], index: number): number {
    return levels.slice(0, index + 1).filter((l) => !l.isBreak).length;
}

// The blinds that come next, looking past any break, or undefined after the last level.
export function nextBlinds(levels: Level[], index: number): Level | undefined {
    return levels.slice(index + 1).find((l) => !l.isBreak);
}

// A break has no blinds. What counts then is what play goes on with, and what comes after that.
export function blindsToShow(levels: Level[], index: number): { main?: Level; following?: Level } {
    const main = levels[index]?.isBreak ? nextBlinds(levels, index) : levels[index];
    return { main, following: main && nextBlinds(levels, levels.indexOf(main)) };
}
