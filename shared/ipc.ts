import type {
    ArchivedTournament,
    BackupOperationResult,
    CreateTournamentConfig,
    NewStructure,
    PhoneRemoteState,
    Offers,
    PlayerForm,
    PlayerProfileData,
    PlayerRecord,
    Prize,
    ProjectorView,
    PurchaseKind,
    RunningTournament,
    SeatMove,
    SettingKey,
    SoundCue,
    StandingRow,
    Structure,
    TournamentResultsData,
    TournamentState,
} from './types';

// Everything the renderer can ask of the main process. `window.api.<name>(...)` runs the
// handler of the same name in electron/ipc/ and returns a promise of its result; if the
// handler throws, the promise rejects.
//
// To add a request: declare it here, list it in REQUESTS below, and write the handler.
// The compiler reports whatever is missing.
export interface ApiRequests {
    // Players
    getPlayers(): PlayerRecord[];
    addPlayer(form: PlayerForm): number; // the new id
    updatePlayer(id: number, form: PlayerForm): void;
    // Refused while the player is in a running tournament; returns the names of those.
    deletePlayer(id: number): { deleted: boolean; runningTournaments: string[] };
    getPlayerProfile(id: number): PlayerProfileData | null;

    // Structures
    getStructures(): Structure[];
    getStructure(id: number): Structure | undefined;
    saveStructure(structure: NewStructure): number; // the new id
    updateStructure(structure: Structure): boolean; // false when it no longer exists
    deleteStructure(id: number): void;

    // The tournament that is loaded
    createTournament(config: CreateTournamentConfig): void;
    getTournamentState(): TournamentState;
    startTimer(): void;
    pauseTimer(): void;
    // `level` is the one the operator saw, as for the next two.
    setTimeLeft(seconds: number, level: number): void;
    // From the level the operator saw (TournamentState.currentLevelIndex). Does nothing if it is
    // not that one anymore: two people skipping it at once must not skip two.
    nextLevel(from: number): void;
    // The first time this only restarts the level, so it also takes the time the operator saw.
    previousLevel(from: number, timeLeft: number): void;
    enterPlayers(playerIds: number[]): void; // from the roster, while it runs
    randomizeSeating(): void;
    // On a free seat, whether they wait for one or sit somewhere else.
    seatPlayer(playerId: number, tableNumber: number, seatNumber: number): void;
    bustPlayer(playerId: number): void;
    unbustPlayer(playerId: number): void;
    undo(actionId: number): void; // TournamentState.undo.id; does nothing if it is not the last one
    setPrizes(prizes: Prize[]): void;
    setOffers(offers: Offers): void;
    // Someone who is out comes back with a rebuy and waits for a seat. `bought` is how many of
    // this kind they had when the operator decided. Does nothing if that has changed: two people
    // recording the same rebuy must not make two. Throws if it was undone.
    buy(playerId: number, kind: PurchaseKind, bought: number): void;
    removePurchase(playerId: number, kind: PurchaseKind): void; // the last one, recorded by mistake
    // The operator has read them and told the players: closes the list everywhere.
    markSeatMovesRead(moves: SeatMove[]): void;
    getStandings(): StandingRow[];
    // Both lists best place first. Returns the id of the archived tournament. `seen` is the state
    // the operator confirmed the places in. Throws if it is not like that anymore: the results of
    // an archived tournament cannot be changed.
    finalizeTournament(
        survivorIds: number[],
        eliminatedIds: number[],
        seen: Pick<TournamentState, 'undo' | 'elapsedTime'>,
    ): number | null;
    stopTournament(): void; // archives without results

    // Other tournaments
    getRunningTournaments(): RunningTournament[];
    switchTournament(id: number): void;
    getArchivedTournaments(): ArchivedTournament[];
    getTournamentResults(id: number): TournamentResultsData | null;
    deleteTournament(id: number): boolean; // false when it is still running

    // Settings and backup
    getSettings(): Record<string, string>;
    setSetting(key: SettingKey, value: string): void;
    importProjectorImage(sourcePath: string): string; // the path of the app's own copy
    exportData(): BackupOperationResult;
    importData(): BackupOperationResult;

    // Controlling the tournament from phones
    getPhoneRemote(): PhoneRemoteState;
    // Lets phones connect, and shows the code for the next one (PhoneRemoteState.code).
    showPhoneCode(): void;
    hidePhoneCode(): void; // turns it all off if no phone has scanned it
    disconnectPhone(id: number): void;
    stopPhoneRemote(): void;

    // Windows
    openProjector(): void;
    closeProjector(): void;
    getProjectorView(): ProjectorView | null; // null: closed
    setProjectorView(view: ProjectorView): void;
    openStructureEditor(id?: number): void;
    setEditorHasUnsavedChanges(hasChanges: boolean): void;
}

// What the main process tells the renderer, with the payload of each event.
// `window.api.<name>(callback)` subscribes and returns a function that unsubscribes.
export interface ApiEvents {
    // After every change to the tournament, and every second while the clock runs.
    onTournamentState: TournamentState;
    onSeatMoves: SeatMove[];
    onSeatMovesRead: SeatMove[];
    onSoundCue: SoundCue; // control panel only, or every window would play it
    onSettingsUpdate: Record<string, string>;
    onStructuresUpdate: void;
    onProjectorView: ProjectorView | null;
    onPhoneRemote: PhoneRemoteState;
    // To an editor window that is already open; null means a new structure.
    onOpenStructure: number | null;
}

export type Api = {
    [K in keyof ApiRequests]: (...args: Parameters<ApiRequests[K]>) => Promise<ReturnType<ApiRequests[K]>>;
} & {
    [K in keyof ApiEvents]: (callback: (payload: ApiEvents[K]) => void) => () => void;
};

// The names again, because the preload needs them at runtime. A missing or misspelled
// one does not compile.
export const REQUESTS: Record<keyof ApiRequests, true> = {
    getPlayers: true,
    addPlayer: true,
    updatePlayer: true,
    deletePlayer: true,
    getPlayerProfile: true,
    getStructures: true,
    getStructure: true,
    saveStructure: true,
    updateStructure: true,
    deleteStructure: true,
    createTournament: true,
    getTournamentState: true,
    startTimer: true,
    pauseTimer: true,
    setTimeLeft: true,
    nextLevel: true,
    previousLevel: true,
    enterPlayers: true,
    randomizeSeating: true,
    seatPlayer: true,
    bustPlayer: true,
    unbustPlayer: true,
    undo: true,
    setPrizes: true,
    setOffers: true,
    buy: true,
    removePurchase: true,
    markSeatMovesRead: true,
    getStandings: true,
    finalizeTournament: true,
    stopTournament: true,
    getRunningTournaments: true,
    switchTournament: true,
    getArchivedTournaments: true,
    getTournamentResults: true,
    deleteTournament: true,
    getSettings: true,
    setSetting: true,
    importProjectorImage: true,
    exportData: true,
    importData: true,
    getPhoneRemote: true,
    showPhoneCode: true,
    hidePhoneCode: true,
    disconnectPhone: true,
    stopPhoneRemote: true,
    openProjector: true,
    closeProjector: true,
    getProjectorView: true,
    setProjectorView: true,
    openStructureEditor: true,
    setEditorHasUnsavedChanges: true,
};

export const EVENTS: Record<keyof ApiEvents, true> = {
    onTournamentState: true,
    onSeatMoves: true,
    onSeatMovesRead: true,
    onSoundCue: true,
    onSettingsUpdate: true,
    onStructuresUpdate: true,
    onProjectorView: true,
    onPhoneRemote: true,
    onOpenStructure: true,
};
