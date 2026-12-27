// Which screen a window opens on, and where. Knows nothing of Electron.

export interface DisplayInfo {
    id: number;
}

// Where the projector opens: the display it was last used on, if that is still
// connected, or else one that does not hide the control panel. With a single
// display (or a mirrored one) there is no choice.
export function chooseProjectorDisplay<T extends DisplayInfo>(
    displays: T[],
    controlPanelDisplayId: number,
    lastUsedId: number | null,
): T | undefined {
    return (
        displays.find((d) => d.id === lastUsedId) ?? displays.find((d) => d.id !== controlPanelDisplayId) ?? displays[0]
    );
}

export interface Rectangle {
    x: number;
    y: number;
    width: number;
    height: number;
}

// The size and position are those of the window when it is not maximized.
export interface WindowPlace extends Rectangle {
    isMaximized: boolean;
}

const TITLE_BAR = 30;

// Where the control panel opens: where it was last time (`stored`, as JSON), unless it would
// be mostly out of reach there. That screen can be gone or have become smaller, and a backup
// brings the place from another computer. `null` means that there is no such place.
export function chooseControlPanelPlace(stored: string | undefined, screens: Rectangle[]): WindowPlace | null {
    const place = parsePlace(stored);
    if (!place) return null;
    // Without its title bar a window cannot be moved back.
    const isWithinReach =
        visiblePart(place, screens) >= 0.5 && visiblePart({ ...place, height: TITLE_BAR }, screens) >= 0.5;
    return isWithinReach ? place : null;
}

// The stored text can be damaged.
function parsePlace(stored: string | undefined): WindowPlace | null {
    try {
        const { x, y, width, height, isMaximized } = JSON.parse(stored ?? 'null') as WindowPlace;
        if (![x, y, width, height].every(Number.isInteger) || width <= 0 || height <= 0) return null;
        return { x, y, width, height, isMaximized: isMaximized === true };
    } catch {
        return null;
    }
}

// How much of a window is on one of the screens, from 0 to 1.
function visiblePart(window: Rectangle, screens: Rectangle[]): number {
    const overlap = (start: number, size: number, otherStart: number, otherSize: number) =>
        Math.max(0, Math.min(start + size, otherStart + otherSize) - Math.max(start, otherStart));
    const visible = screens.reduce(
        (sum, screen) =>
            sum +
            overlap(window.x, window.width, screen.x, screen.width) *
                overlap(window.y, window.height, screen.y, screen.height),
        0,
    );
    return visible / (window.width * window.height);
}
