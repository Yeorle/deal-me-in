import AdmZip from 'adm-zip';
import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import {
    getAllRowsForExport,
    replaceAllData,
    DataDumpRows,
    PlayerExportRow,
    StructureExportRow,
    TournamentExportRow,
    TournamentResultExportRow,
    SettingExportRow,
} from './db';
import { damageIn } from './db/damage';
import { UserError } from './texts';

// Full-data backup archive (.dmibak — a plain zip):
//   manifest.json   format id/version, app version, export date, row counts
//   data.json       dump of all five tables, primary keys preserved
//   photos/*        player photos (verbatim copies from userData/photos)
//   projector/*     projector images (verbatim copies from userData/projector)
//
// The DB stores absolute media paths in three places (Players.photo_path,
// embedded players inside Tournaments.state JSON, backgroundImage/logoPath in
// the projectorTheme setting), and absolute paths are wrong on any other
// machine. Export rewrites them to archive-relative paths (photos/<file>,
// projector/<file>); import rewrites them back to absolute paths under the
// destination userData. Everything path-related below is pure so it can run
// under vitest with `electron` and `./db` mocked.

export const BACKUP_FORMAT = 'dealmein-backup';
// 2: results count rebuys and add-ons. Without them, an older app would show wrong earnings.
export const BACKUP_FORMAT_VERSION = 2;

// Import guards against a zip bomb / pathological archive. Backups hold small
// JSON plus user photos, so these are far above any legitimate payload while
// still bounding the synchronous main-process decompression.
const MAX_ENTRY_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;

// Zip compression method: no compression.
const STORED = 0;

// Only a damaged or hand-made file gets here, so the detail is for whoever looks into it
// and not translated.
const damaged = (detail: string) => new UserError('backup.damaged', { detail });

export interface BackupManifest {
    format: string;
    formatVersion: number;
    appVersion: string;
    exportedAt: string;
    counts: Record<string, number>;
}

export interface MediaFileRef {
    absPath: string;
    zipPath: string;
}

interface EmbeddedPlayerRef {
    photo_path?: string | null;
}

interface StateSnapshotShape {
    tables?: { seats?: { player?: EmbeddedPlayerRef | null }[] }[];
    unassignedPlayers?: EmbeddedPlayerRef[];
    bustedPlayers?: EmbeddedPlayerRef[];
}

// Returns the replacement for a media path, or null to drop the reference.
type PathRewrite = (value: string) => string | null;

function rewriteStatePhotoPaths(stateJson: string | null, rewrite: PathRewrite): string | null {
    if (!stateJson) return stateJson;
    try {
        const state = JSON.parse(stateJson) as StateSnapshotShape;
        let changed = false;
        const visit = (p: EmbeddedPlayerRef | null | undefined) => {
            if (p && typeof p.photo_path === 'string' && p.photo_path) {
                const next = rewrite(p.photo_path);
                if (next !== p.photo_path) {
                    p.photo_path = next;
                    changed = true;
                }
            }
        };
        for (const table of state.tables ?? []) {
            for (const seat of table.seats ?? []) visit(seat.player);
        }
        for (const p of state.unassignedPlayers ?? []) visit(p);
        for (const p of state.bustedPlayers ?? []) visit(p);
        return changed ? JSON.stringify(state) : stateJson;
    } catch {
        // Unparseable snapshot — keep it verbatim rather than fail the backup.
        return stateJson;
    }
}

function rewriteProjectorThemePaths(value: string, rewrite: PathRewrite): string {
    try {
        const theme = JSON.parse(value) as { backgroundImage?: string | null; logoPath?: string | null };
        let changed = false;
        for (const key of ['backgroundImage', 'logoPath'] as const) {
            const current = theme[key];
            if (typeof current === 'string' && current) {
                const next = rewrite(current);
                if (next !== current) {
                    theme[key] = next;
                    changed = true;
                }
            }
        }
        return changed ? JSON.stringify(theme) : value;
    } catch {
        return value;
    }
}

// Absolute paths → archive-relative, collecting the set of files to pack.
// Deduped by absolute path; a basename collision between distinct files gets a
// uniquifying prefix (can't happen with importFileToUserData names, but a
// backup must never silently pack the wrong file).
// When userDataDir is given, register() refuses to pack anything outside
// <userDataDir>/<folder> — export must never turn an arbitrary readable file
// on disk into part of the shareable archive (defense in depth: today only
// importFileToUserData writes these paths, but nothing else enforces it).
export function relativizeDump(
    rows: DataDumpRows,
    userDataDir?: string,
): { dump: DataDumpRows; files: MediaFileRef[] } {
    const dump = structuredClone(rows);
    const byAbsPath = new Map<string, string>();
    const usedZipPaths = new Set<string>();
    const register = (absPath: string, folder: 'photos' | 'projector'): string => {
        if (userDataDir) {
            const root = path.join(userDataDir, folder) + path.sep;
            if (!absPath.startsWith(root)) return absPath;
        }
        const existing = byAbsPath.get(absPath);
        if (existing) return existing;
        let zipPath = `${folder}/${path.basename(absPath)}`;
        let i = 2;
        while (usedZipPaths.has(zipPath)) {
            zipPath = `${folder}/${i}-${path.basename(absPath)}`;
            i++;
        }
        byAbsPath.set(absPath, zipPath);
        usedZipPaths.add(zipPath);
        return zipPath;
    };

    for (const p of dump.players) {
        if (p.photo_path) p.photo_path = register(p.photo_path, 'photos');
    }
    for (const t of dump.tournaments) {
        t.state = rewriteStatePhotoPaths(t.state, (abs) => register(abs, 'photos'));
    }
    for (const s of dump.settings) {
        if (s.key === 'projectorTheme') {
            s.value = rewriteProjectorThemePaths(s.value, (abs) => register(abs, 'projector'));
        }
    }
    return { dump, files: [...byAbsPath].map(([absPath, zipPath]) => ({ absPath, zipPath })) };
}

const ARCHIVE_RELATIVE = /^(photos|projector)\/[^/\\]+$/;

// Archive-relative paths → absolute paths under the destination userData. Anything
// else is dropped: a path from another machine is useless here, and the app would
// later delete whatever file it names when the photo is replaced.
export function absolutizeDump(dump: DataDumpRows, userDataDir: string): DataDumpRows {
    const out = structuredClone(dump);
    const toAbs: PathRewrite = (value) => {
        if (!ARCHIVE_RELATIVE.test(value)) return null;
        // `[^/\\]+` matches the literal ".." — reject dot segments so a
        // hand-crafted "photos/.." can't resolve to userData itself.
        const parts = value.split('/');
        if (parts.some((seg) => seg === '.' || seg === '..')) return null;
        return path.join(userDataDir, ...parts);
    };

    for (const p of out.players) {
        if (p.photo_path) p.photo_path = toAbs(p.photo_path);
    }
    for (const t of out.tournaments) {
        t.state = rewriteStatePhotoPaths(t.state, toAbs);
    }
    for (const s of out.settings) {
        if (s.key === 'projectorTheme') {
            s.value = rewriteProjectorThemePaths(s.value, toAbs);
        }
    }
    return out;
}

export function buildManifest(dump: DataDumpRows, appVersion: string): BackupManifest {
    return {
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
        appVersion,
        exportedAt: new Date().toISOString(),
        counts: {
            players: dump.players.length,
            structures: dump.structures.length,
            tournaments: dump.tournaments.length,
            results: dump.tournamentResults.length,
            settings: dump.settings.length,
        },
    };
}

export function validateManifest(json: unknown): BackupManifest {
    const m = json as Partial<BackupManifest> | null;
    if (!m || typeof m !== 'object' || m.format !== BACKUP_FORMAT) {
        throw new UserError('backup.notABackup');
    }
    if (typeof m.formatVersion !== 'number' || !Number.isInteger(m.formatVersion) || m.formatVersion < 1) {
        throw damaged('invalid format version');
    }
    if (m.formatVersion > BACKUP_FORMAT_VERSION) {
        throw new UserError('backup.newer');
    }
    return m as BackupManifest;
}

function num(v: unknown, dflt: number): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

// For INTEGER columns (place, playtime_sec, starting_chips): SQLite stores
// 1.5 in an INTEGER-affinity column as REAL — reject fractions like reqId does.
function numInt(v: unknown, dflt: number): number {
    return typeof v === 'number' && Number.isInteger(v) ? v : dflt;
}

function numOrNull(v: unknown): number | null {
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown, dflt: string): string {
    return typeof v === 'string' ? v : dflt;
}

function strOrNull(v: unknown): string | null {
    return typeof v === 'string' ? v : null;
}

function reqId(v: unknown, table: string): number {
    if (typeof v !== 'number' || !Number.isInteger(v)) {
        throw damaged(`a row in "${table}" has a missing or invalid id`);
    }
    return v;
}

type Raw = Record<string, unknown>;

function isJsonObject(json: string | null): boolean {
    try {
        const value: unknown = JSON.parse(json ?? 'null');
        return !!value && typeof value === 'object' && !Array.isArray(value);
    } catch {
        return false;
    }
}

// Shape-check data.json and normalize every row: rows from older exports may
// miss columns added later — fill them with the same defaults the migrations
// would (and never let `undefined` reach better-sqlite3, which rejects it).
export function validateDump(json: unknown): DataDumpRows {
    const d = json as Record<string, unknown> | null;
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
        throw damaged('data.json is not an object');
    }
    for (const key of ['players', 'structures', 'tournaments', 'tournamentResults', 'settings'] as const) {
        if (!Array.isArray(d[key])) {
            throw damaged(`data.json is missing the "${key}" table`);
        }
    }
    const players = (d.players as Raw[]).map((p): PlayerExportRow => ({
        id: reqId(p.id, 'players'),
        name: str(p.name, ''),
        nickname: strOrNull(p.nickname),
        email: strOrNull(p.email),
        photo_path: strOrNull(p.photo_path),
        is_deleted: num(p.is_deleted, 0) ? 1 : 0,
    }));
    const structures = (d.structures as Raw[]).map((s): StructureExportRow => ({
        id: reqId(s.id, 'structures'),
        name: str(s.name, ''),
        starting_chips: numInt(s.starting_chips, 0),
        data: strOrNull(s.data),
    }));
    const structureIds = new Set(structures.map((s) => s.id));
    const tournaments = (d.tournaments as Raw[]).map((t): TournamentExportRow => {
        const id = reqId(t.id, 'tournaments');
        let status = str(t.status, 'running');
        const state = strOrNull(t.state);
        const structureId = numOrNull(t.structure_id);
        // The app cannot reopen a running tournament without a readable state. Keep it as
        // an archived one instead of refusing the whole backup because of it.
        if (status === 'running' && !isJsonObject(state)) status = 'archived';
        return {
            id,
            name: str(t.name, ''),
            start_date: strOrNull(t.start_date),
            end_date: strOrNull(t.end_date),
            status,
            state,
            entry_fee: num(t.entry_fee, 0),
            currency: str(t.currency, 'EUR'),
            // Older versions left references to deleted structures. Nothing needs them: the
            // levels are part of the state and the name is stored below.
            structure_id: structureId !== null && structureIds.has(structureId) ? structureId : null,
            structure_name: strOrNull(t.structure_name),
        };
    });
    const tournamentResults = (d.tournamentResults as Raw[]).map((r): TournamentResultExportRow => ({
        id: reqId(r.id, 'tournamentResults'),
        tournament_id: reqId(r.tournament_id, 'tournamentResults'),
        player_id: reqId(r.player_id, 'tournamentResults'),
        place: numInt(r.place, 0),
        playtime_sec: numInt(r.playtime_sec, 0),
        prize: num(r.prize, 0),
        entry_fee: num(r.entry_fee, 0),
        rebuys: numInt(r.rebuys, 0),
        add_ons: numInt(r.add_ons, 0),
        extra_paid: num(r.extra_paid, 0),
    }));
    const settings = (d.settings as Raw[]).map((s): SettingExportRow => {
        if (typeof s.key !== 'string' || !s.key) {
            throw damaged('a settings row has no key');
        }
        return { key: s.key, value: str(s.value, '') };
    });
    return { players, structures, tournaments, tournamentResults, settings };
}

// Referential-integrity / uniqueness checks that better-sqlite3 would enforce
// (and therefore make replaceAllData throw). They must run BEFORE anything is
// written — the transaction rolls the DB back cleanly, but media files are
// extracted on disk and must never be clobbered by an import that then fails.
export function validateReferentialIntegrity(dump: DataDumpRows): void {
    const checkUniqueIds = (rows: { id: number }[], table: string) => {
        const seen = new Set<number>();
        for (const r of rows) {
            if (seen.has(r.id)) {
                throw damaged(`duplicate id ${r.id} in "${table}"`);
            }
            seen.add(r.id);
        }
    };
    checkUniqueIds(dump.players, 'players');
    checkUniqueIds(dump.structures, 'structures');
    checkUniqueIds(dump.tournaments, 'tournaments');
    checkUniqueIds(dump.tournamentResults, 'tournamentResults');

    const seenKeys = new Set<string>();
    for (const s of dump.settings) {
        if (seenKeys.has(s.key)) {
            throw damaged(`duplicate settings key "${s.key}"`);
        }
        seenKeys.add(s.key);
    }

    const playerIds = new Set(dump.players.map((p) => p.id));
    const tournamentIds = new Set(dump.tournaments.map((t) => t.id));
    const seenPairs = new Set<string>();
    for (const r of dump.tournamentResults) {
        if (!tournamentIds.has(r.tournament_id)) {
            throw damaged(`a result references missing tournament ${r.tournament_id}`);
        }
        if (!playerIds.has(r.player_id)) {
            throw damaged(`a result references missing player ${r.player_id}`);
        }
        const pair = `${r.tournament_id}:${r.player_id}`;
        if (seenPairs.has(pair)) {
            throw damaged('duplicate result rows for the same tournament and player');
        }
        seenPairs.add(pair);
    }
}

// Only flat entries directly inside photos/ or projector/ are extractable —
// everything else (nested dirs, ../ traversal, absolute paths) is ignored.
export function sanitizeZipEntryName(entryName: string): { folder: 'photos' | 'projector'; basename: string } | null {
    const [, folder, basename] = /^(photos|projector)\/([^/\\]+)$/.exec(entryName) ?? [];
    if (!basename || basename === '.' || basename === '..') return null;
    return { folder: folder as 'photos' | 'projector', basename };
}

// ---------------------------------------------------------------------------
// IO — main process only.

// Damage that turns up while the app runs also stops an import, which exports first. At the next
// start the app finds it and saves what it can (rescue.ts).
function readAllRows(): DataDumpRows {
    try {
        return getAllRowsForExport();
    } catch (e) {
        if (damageIn(e)) throw new UserError('backup.databaseDamaged', {}, { cause: e });
        throw e;
    }
}

export function exportAllData(targetFilePath: string, userDataDir?: string): void {
    const rows = readAllRows();
    // Explicit root (or the app userData) so export only ever packs files the
    // app manages — never an arbitrary path that happens to sit in the DB.
    const { dump, files } = relativizeDump(rows, userDataDir ?? app.getPath('userData'));
    const manifest = buildManifest(dump, app.getVersion());

    const zip = new AdmZip();
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));
    zip.addFile('data.json', Buffer.from(JSON.stringify(dump)));
    for (const f of files) {
        // A dangling/unreadable media path must not abort the backup — skip it.
        // existsSync only proves the path exists: a directory, a permission error,
        // or a transient lock still throws from readFileSync and would abort the
        // whole export (including the automatic pre-import safety backup).
        try {
            const entry = zip.addFile(f.zipPath, fs.readFileSync(f.absPath));
            entry.header.method = STORED; // images are compressed already
        } catch {
            // skip unreadable media
        }
    }

    // Write to a temp name, check the result, then rename. A full disk can cut a file
    // short without any error, and a backup that cannot be restored is worse than an
    // error message now.
    const tmpPath = targetFilePath + '.tmp';
    try {
        fs.writeFileSync(tmpPath, zip.toBuffer(), { flush: true });
        readArchive(tmpPath);
        fs.renameSync(tmpPath, targetFilePath);
    } catch (e) {
        try {
            fs.unlinkSync(tmpPath);
        } catch {
            // best-effort cleanup
        }
        throw new UserError('backup.notSaved', { detail: e instanceof Error ? e.message : String(e) }, { cause: e });
    }
}

// Opens an archive and checks everything that an import relies on, without writing
// anything. Export runs its own result through it.
function readArchive(filePath: string): { zip: AdmZip; dump: DataDumpRows } {
    let zip: AdmZip;
    try {
        zip = new AdmZip(filePath);
    } catch {
        throw new UserError('backup.notABackup');
    }
    // Reject an archive that would decompress to an unreasonable size BEFORE
    // reading any entry (AdmZip loads the whole file up front and getData()
    // inflates synchronously on the main process).
    let totalUncompressed = 0;
    for (const entry of zip.getEntries()) {
        const size = entry.header.size;
        if (size > MAX_ENTRY_UNCOMPRESSED_BYTES) {
            throw damaged('the archive contains an unexpectedly large entry');
        }
        totalUncompressed += size;
        if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
            throw new UserError('backup.tooLarge');
        }
    }
    validateManifest(parseJsonEntry(zip, 'manifest.json'));
    const dump = validateDump(parseJsonEntry(zip, 'data.json'));
    validateReferentialIntegrity(dump);
    return { zip, dump };
}

export const shortList = (files: string[]) => files.slice(0, 5).join(', ') + (files.length > 5 ? ', …' : '');

// The data was replaced, but images could not be written afterwards. The caller must load
// the imported data as after any other import: going on with the tournament in memory would
// overwrite it.
export class MediaExtractionError extends UserError {
    constructor(
        failedEntries: string[],
        readonly safetyBackupPath: string,
    ) {
        super('backup.missingImages', {
            n: failedEntries.length,
            files: shortList(failedEntries),
            path: safetyBackupPath,
        });
    }
}

function parseJsonEntry(zip: AdmZip, entryName: string): unknown {
    const entry = zip.getEntry(entryName);
    if (!entry) {
        throw new UserError('backup.notABackup');
    }
    try {
        return JSON.parse(entry.getData().toString('utf-8'));
    } catch {
        throw damaged(`${entryName} is not valid JSON`);
    }
}

export interface Backup {
    rows: DataDumpRows; // with paths to the images on this computer
    writeImages: () => string[]; // returns those that could not be written
}

// Validates the entire archive before the first write: row shapes AND referential
// integrity/uniqueness, so replaceAllData() cannot throw on well-formed-but-inconsistent
// data. Write the images only once the rows are in place: a failed import must not clobber
// existing photos.
export function readBackup(filePath: string): Backup {
    const userDataDir = app.getPath('userData');
    const { zip, dump } = readArchive(filePath);
    return {
        rows: absolutizeDump(dump, userDataDir),
        writeImages() {
            // Extract each file independently so one bad entry doesn't abort the rest.
            const failed: string[] = [];
            for (const entry of zip.getEntries()) {
                const safe = sanitizeZipEntryName(entry.entryName);
                if (!safe) continue;
                const destDir = path.join(userDataDir, safe.folder);
                try {
                    fs.mkdirSync(destDir, { recursive: true });
                    fs.writeFileSync(path.join(destDir, safe.basename), entry.getData());
                } catch {
                    failed.push(`${safe.folder}/${safe.basename}`);
                }
            }
            return failed;
        },
    };
}

// Full replace: writes a safety backup of the current data, swaps the DB contents in one
// transaction, and only then extracts media files.
// Every in-memory consumer (tournament singleton, open windows, renderer
// settings) is stale after this returns — the caller must rehydrate the
// singleton (tournamentManager.reloadFromDb()) and reload every window.
export function importAllData(sourceFilePath: string): { safetyBackupPath: string } {
    const { rows, writeImages } = readBackup(sourceFilePath);

    const backupsDir = path.join(app.getPath('userData'), 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyBackupPath = path.join(backupsDir, `pre-import-${stamp}.dmibak`);
    exportAllData(safetyBackupPath);

    replaceAllData(rows);

    // From here on the DB swap has committed, so only a disk-level failure could leave media
    // missing behind live references. Report it, and the caller must rehydrate rather than
    // resume the old in-memory state.
    const failed = writeImages();
    if (failed.length > 0) throw new MediaExtractionError(failed, safetyBackupPath);

    return { safetyBackupPath };
}
