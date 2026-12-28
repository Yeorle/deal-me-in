// Shapes used by both the main process and the renderer. Nothing in shared/ may depend
// on Node, Electron or the browser.

// A player as stored in the roster.
export interface PlayerRecord {
    id: number;
    name: string;
    nickname: string | null;
    email: string | null;
    photo_path: string | null;
}

// What the roster forms send.
export interface PlayerForm {
    name: string;
    nickname: string;
    email: string;
    // A new photo, small and as WebP (src/utils/photo.ts). Null removes the current one, and
    // without it nothing changes.
    photo?: Uint8Array | null;
}

// A player in a tournament: only what is needed to show them. Tournament states outlive
// the player, so they must not contain more personal data than this.
export interface Player {
    id: number;
    name: string;
    nickname?: string;
    photo_path?: string;
}

export interface NewStructure {
    name: string;
    starting_chips: number;
    data: string; // JSON-encoded Level[], durations in minutes
}

export interface Structure extends NewStructure {
    id: number;
}

export interface RunningTournament {
    id: number;
    name: string;
    start_date: string | null;
}

export interface Seat {
    seatNumber: number;
    player: Player | null; // null if empty seat
}

export interface Table {
    tableNumber: number;
    seats: Seat[];
}

export interface Level {
    smallBlind: number;
    bigBlind: number;
    ante?: number;
    // Seconds in a tournament, but minutes in a stored Structure: the
    // `tournament:create` handler converts.
    duration: number;
    isBreak?: boolean;
}

export interface Prize {
    place: number;
    amount: number;
}

// What players can buy during a tournament, besides their entry.
export interface Offer {
    price: number;
    chips: number;
    lastLevel: number | null; // until its end; null: always
}

export type PurchaseKind = 'rebuy' | 'addOn';

export interface Purchase {
    playerId: number;
    kind: PurchaseKind;
    // At the time it was bought.
    price: number;
    chips: number;
}

// Until when players can enter, and what they can buy. Null: not offered.
export interface Offers {
    rebuy: Offer | null;
    addOn: Offer | null; // one for each player
    lastEntryLevel: number | null; // late registration ends with it; null: no limit
}

export interface StandingRow {
    place: number;
    playerId: number;
    name: string;
    photoPath?: string | null;
    playtimeSec: number;
    prize: number;
    paid: number; // the entry fee, rebuys and add-ons
    isSurvivor: boolean; // still playing when finalized: the operator orders these
}

export interface ArchivedTournament {
    id: number;
    name: string;
    start_date: string | null;
    end_date: string | null;
    structure_name: string | null;
    entry_fee: number;
    currency: string;
    player_count: number;
    prize_pool: number;
    winner_name: string | null;
}

export interface TournamentResultRow {
    place: number;
    player_id: number;
    playtime_sec: number;
    prize: number;
    entry_fee: number;
    rebuys: number;
    add_ons: number;
    extra_paid: number; // for the rebuys and add-ons
    name: string | null;
    nickname: string | null;
    photo_path: string | null;
    is_deleted: number;
}

export interface TournamentResultsData {
    tournament: {
        id: number;
        name: string;
        start_date: string | null;
        end_date: string | null;
        entry_fee: number;
        currency: string;
        structure_name: string | null;
    };
    results: TournamentResultRow[];
}

export interface PlayerHistoryRow {
    tournament_id: number;
    name: string;
    start_date: string | null;
    place: number;
    playtime_sec: number;
    prize: number;
    entry_fee: number;
    extra_paid: number; // for rebuys and add-ons
    // Snapshot taken at tournament creation — never re-label history with the
    // current settings currency.
    currency: string;
}

export interface PlayerProfileData {
    player: PlayerRecord;
    stats: {
        tournaments: number;
        total_playtime: number;
        best_place: number | null;
        wins: number;
        cashes: number;
    };
    history: PlayerHistoryRow[];
    earnings_by_currency: { currency: string; total: number }[];
}

export type SeatLocation = { kind: 'unassigned' } | { kind: 'seat'; tableNumber: number; seatNumber: number };

export type SeatMoveReason = 'random' | 'manual' | 'merge' | 'balance' | 'final-table' | 'undo';

export interface SeatMove {
    playerName: string;
    from: SeatLocation;
    to: SeatLocation;
    reason: SeatMoveReason;
}

export type Language = 'en' | 'fr';
export type AccentName = 'slate' | 'pine' | 'terracotta' | 'plum' | 'charcoal';
export type CurrencyCode = 'EUR' | 'USD' | 'GBP' | 'CHF';

export interface ProjectorTheme {
    backgroundType: 'color' | 'image';
    backgroundColor: string; // hex, e.g. '#f5f5f5'
    backgroundImage: string | null; // absolute file path, or null
    textColor: string; // hex, e.g. '#1a1a1a'
    logoPath: string | null; // absolute file path; null = bundled default logo
    textShadow: boolean; // soft halo behind text for legibility
    textShadowColor: string; // hex
    textShadowBlur: number; // px blur radius (strength)
    textOutline: boolean; // stroke around each glyph
    textOutlineColor: string; // hex
    textOutlineWidth: number; // px stroke width
}

// The volume is never 0, so there is one way to be silent, and it does not lose the volume.
export interface SoundSettings {
    volume: number; // percent, from MIN_VOLUME to 100
    isMuted: boolean;
}

// Result of the backup export/import IPC calls. `canceled` means the user
// dismissed the native dialog (not an error). `path` is the written archive
// (export); `backupPath` is the automatic pre-import safety copy (import).
export interface BackupOperationResult {
    ok: boolean;
    canceled?: boolean;
    path?: string;
    backupPath?: string;
    error?: string;
}

// An address of this computer, and the name the system has for the network it is in.
export interface NetworkAddress {
    address: string;
    network: string;
}

// Controlling the tournament from phones. A phone opens http://<address>:<port>/#<code>.
export interface PhoneRemoteState {
    port: number | null; // null: off, nothing listens
    addresses: NetworkAddress[]; // where phones may reach it, most likely first
    code: string | null; // for the next phone, while it is on the screen
    phones: { id: number; name: string; isConnected: boolean }[];
}

// What the projector shows during a tournament.
export type ProjectorView = 'clock' | 'seats';

// The settings the operator can change.
export type SettingKey = 'language' | 'accentColor' | 'currency' | 'projectorTheme' | 'sound';

export interface AppSettings {
    language: Language;
    accentColor: AccentName;
    currency: CurrencyCode;
    projector: Partial<ProjectorTheme>; // only what the operator chose
    sound: SoundSettings;
}

// What the operator can take back.
export type UndoAction =
    | 'enter'
    | 'bust'
    | 'unbust'
    | 'seat'
    | 'move'
    | 'draw'
    | 'nextLevel'
    | 'previousLevel'
    | 'setTime'
    | 'prizes'
    | 'rebuy'
    | 'addOn'
    | 'removePurchase'
    | 'offers';

export interface TournamentState {
    id?: number;
    currentLevelIndex: number;
    timeLeftInLevel: number; // seconds
    isPaused: boolean;
    playersRemaining: number;
    totalEntries: number;
    // Late registration ends with this level, or never if it is null. Only a reminder.
    lateEntry: { lastLevel: number | null; isOpen: boolean };
    currentLevel?: Level;
    nextLevel?: Level;
    levels: Level[];
    tables: Table[];
    unassignedPlayers: Player[];
    bustedPlayers: Player[];
    isActive: boolean;
    name?: string;
    autoBalance?: boolean;
    autoMerge?: boolean;
    shuffleFinalTable?: boolean;
    startingChips?: number;
    timeUntilNextBreak?: number | null;
    elapsedTime: number; // seconds the clock has been running
    prizes: Prize[];
    entryFee?: number;
    totalPaid: number; // by all players together
    totalChips: number; // of everyone still in
    // What can be bought, and whether it is still time for it. Null: not offered.
    rebuy: (Offer & { isOpen: boolean }) | null;
    addOn: (Offer & { isOpen: boolean }) | null;
    purchases: Purchase[];
    // Currency snapshot taken at tournament creation — format money with it,
    // not the current settings currency.
    currency?: string;
    // The last attempt to save failed: changes since then would be lost if the
    // app closed now.
    saveFailed: boolean;
    // The last thing the operator did, if it can be undone: window.api.undo(id).
    undo?: { id: number; action: UndoAction; playerNames: string[] };
}

export type SoundCue = 'level-warning' | 'level-start' | 'break-start' | 'eliminate';

// What the operator enters to create a tournament.
export interface CreateTournamentConfig extends Offers {
    structureId: number;
    playerIds: number[];
    tableCount: number;
    maxPlayersPerTable: number;
    name: string;
    autoBalance: boolean;
    autoMerge: boolean;
    shuffleFinalTable: boolean;
    prizes: Prize[];
    entryFee: number;
}
