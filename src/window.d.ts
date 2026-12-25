import type {
    ArchivedTournament,
    BackupOperationResult,
    CreateTournamentConfig,
    Player,
    PlayerProfileData,
    SeatMove,
    SoundCue,
    StandingRow,
    Structure,
    TournamentResultsData,
    TournamentState,
} from '../shared/types';

declare global {
    // package.json version, injected by Vite's `define` (see vite.config.ts).
    const __APP_VERSION__: string;

    interface Window {
        // Channel-whitelisted raw bridge (see electron/preload.ts): `on` accepts
        // 'timer-update' | 'structures-updated', `send` accepts the two timer
        // controls. Everything else must go through window.api.
        ipcRenderer: {
            on: <T = unknown>(channel: 'timer-update' | 'structures-updated', listener: (arg: T) => void) => () => void;
            send: (channel: 'start-timer' | 'pause-timer') => void;
        };
        api: {
            getPlayers: () => Promise<Player[]>;
            addPlayer: (
                player: Player & { photoPath?: string },
            ) => Promise<{ changes: number; lastInsertRowid: number | bigint }>;
            updatePlayer: (
                player: Player & { photoPath?: string },
            ) => Promise<{ changes: number; lastInsertRowid: number | bigint }>;
            // Refused while the player is in a running tournament (names returned).
            deletePlayer: (id: number) => Promise<{ deleted: boolean; runningTournaments: string[] }>;
            saveStructure: (structure: Structure) => Promise<{ lastInsertRowid: number | bigint }>;
            getStructure: (id: number) => Promise<Structure | undefined>;
            // `changes` is 0 when the structure no longer exists.
            updateStructure: (structure: Structure) => Promise<{ changes: number }>;
            deleteStructure: (id: number) => Promise<void>;
            randomizeSeating: (playersPerTable?: number) => Promise<void>;
            bustPlayer: (playerId: number) => Promise<void>;
            unbustPlayer: (playerId: number) => Promise<void>;
            seatPlayer: (playerId: number, tableNumber: number, seatNumber: number) => Promise<void>;
            openProjector: () => Promise<void>;
            closeProjector: () => Promise<void>;
            isProjectorOpen: () => Promise<boolean>;
            onProjectorOpen: (callback: (isOpen: boolean) => void) => () => void;
            getStructures: () => Promise<Structure[]>;
            openStructureEditor: (id?: number) => Promise<void>;
            // Sent to an editor window that is already open; null means a new structure.
            onOpenStructure: (callback: (id: number | null) => void) => () => void;
            setEditorHasUnsavedChanges: (hasChanges: boolean) => void;
            createTournament: (config: CreateTournamentConfig) => Promise<{ success: boolean }>;
            getTournamentState: () => Promise<TournamentState>;
            getStandings: () => Promise<StandingRow[]>;
            // Both lists best place first.
            finalizeTournament: (survivorIds: number[], eliminatedIds: number[]) => Promise<number | null>;
            getTournamentResults: (id: number) => Promise<TournamentResultsData | null>;
            getPlayerProfile: (id: number) => Promise<PlayerProfileData | null>;
            getRunningTournaments: () => Promise<{ id: number; name: string; start_date: string }[]>;
            switchTournament: (id: number) => Promise<void>;
            stopTournament: () => Promise<void>;
            setTimeLeft: (seconds: number) => void;
            nextLevel: () => void;
            previousLevel: () => void;
            getArchivedTournaments: () => Promise<ArchivedTournament[]>;
            deleteTournament: (id: number) => Promise<void>;
            onSeatMoves: (callback: (moves: SeatMove[]) => void) => () => void;
            getSettings: () => Promise<Record<string, string>>;
            setSetting: (key: string, value: string) => Promise<Record<string, string>>;
            importProjectorImage: (sourcePath: string) => Promise<string>;
            exportData: () => Promise<BackupOperationResult>;
            importData: () => Promise<BackupOperationResult>;
            getPathForFile: (file: File) => string;
            onSettingsUpdate: (callback: (settings: Record<string, string>) => void) => () => void;
            onSoundCue: (callback: (cue: SoundCue) => void) => () => void;
        };
    }
}
