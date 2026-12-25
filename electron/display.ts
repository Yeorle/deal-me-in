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
