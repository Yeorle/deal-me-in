import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import AdmZip from 'adm-zip';

// backup.ts imports electron (app.getPath/getVersion) and the db layer for its
// IO half; both are mocked so the pure dump/path logic runs under plain Node.
vi.mock('electron', () => ({
    app: {
        getPath: vi.fn(() => '/mock/userData'),
        getVersion: vi.fn(() => '1.0.0'),
        isPackaged: true,
    },
}));

vi.mock('../electron/db', () => ({
    getAllRowsForExport: vi.fn(),
    replaceAllData: vi.fn(),
}));

import {
    relativizeDump,
    absolutizeDump,
    buildManifest,
    validateManifest,
    validateDump,
    validateReferentialIntegrity,
    sanitizeZipEntryName,
    exportAllData,
    importAllData,
    BACKUP_FORMAT,
    BACKUP_FORMAT_VERSION,
} from '../electron/backup';
import { getAllRowsForExport, replaceAllData } from '../electron/db';
import type { DataDumpRows } from '../electron/db';
import { app } from 'electron';

const SRC = '/home/alice/.config/deal-me-in';
const DST = '/home/bob/.config/deal-me-in';

function makeRows(root = SRC): DataDumpRows {
    const photoPath = (name: string) => path.join(root, 'photos', name);
    const state = {
        tables: [
            {
                id: 1,
                seats: [
                    { seatNumber: 1, player: { id: 1, name: 'Alice', photo_path: photoPath('111-aaa.jpg') } },
                    { seatNumber: 2, player: null },
                ],
            },
        ],
        unassignedPlayers: [{ id: 2, name: 'Bob', photo_path: photoPath('222-bbb.png') }],
        bustedPlayers: [{ id: 3, name: 'Carol', photo_path: null }],
    };
    return {
        players: [
            {
                id: 1,
                name: 'Alice',
                nickname: 'A',
                email: 'a@example.com',
                photo_path: photoPath('111-aaa.jpg'),
                is_deleted: 0,
            },
            { id: 2, name: 'Bob', nickname: null, email: null, photo_path: photoPath('222-bbb.png'), is_deleted: 0 },
            { id: 3, name: '', nickname: null, email: null, photo_path: null, is_deleted: 1 },
        ],
        structures: [{ id: 1, name: 'Turbo', starting_chips: 10000, data: '[]' }],
        tournaments: [
            {
                id: 7,
                name: 'Friday Game',
                start_date: '2026-07-01 20:00:00',
                end_date: null,
                status: 'running',
                state: JSON.stringify(state),
                entry_fee: 20,
                currency: 'EUR',
                structure_id: 1,
                structure_name: 'Turbo',
            },
        ],
        tournamentResults: [
            {
                id: 1,
                tournament_id: 7,
                player_id: 3,
                place: 3,
                playtime_sec: 3600,
                prize: 0,
                entry_fee: 20,
                rebuys: 1,
                add_ons: 1,
                extra_paid: 30,
            },
        ],
        settings: [
            { key: 'currency', value: 'EUR' },
            {
                key: 'projectorTheme',
                value: JSON.stringify({
                    backgroundType: 'image',
                    backgroundImage: path.join(root, 'projector', '333-ccc.png'),
                    logoPath: path.join(root, 'projector', '444-ddd.svg'),
                    textColor: '#1a1a1a',
                }),
            },
        ],
    };
}

describe('relativizeDump', () => {
    it('rewrites paths in all three locations and collects the files', () => {
        const rows = makeRows();
        const { dump, files } = relativizeDump(rows);

        expect(dump.players[0].photo_path).toBe('photos/111-aaa.jpg');
        expect(dump.players[1].photo_path).toBe('photos/222-bbb.png');
        expect(dump.players[2].photo_path).toBeNull();

        const state = JSON.parse(dump.tournaments[0].state!);
        expect(state.tables[0].seats[0].player.photo_path).toBe('photos/111-aaa.jpg');
        expect(state.unassignedPlayers[0].photo_path).toBe('photos/222-bbb.png');
        expect(state.bustedPlayers[0].photo_path).toBeNull();

        const theme = JSON.parse(dump.settings[1].value);
        expect(theme.backgroundImage).toBe('projector/333-ccc.png');
        expect(theme.logoPath).toBe('projector/444-ddd.svg');

        // Files deduped: Alice's photo is referenced by her row AND the state.
        expect(files).toHaveLength(4);
        expect(files).toContainEqual({
            absPath: path.join(SRC, 'photos', '111-aaa.jpg'),
            zipPath: 'photos/111-aaa.jpg',
        });
        expect(files).toContainEqual({
            absPath: path.join(SRC, 'projector', '444-ddd.svg'),
            zipPath: 'projector/444-ddd.svg',
        });
    });

    it('does not mutate its input', () => {
        const rows = makeRows();
        const before = structuredClone(rows);
        relativizeDump(rows);
        expect(rows).toEqual(before);
    });

    it('uniquifies zip paths when two distinct files share a basename', () => {
        const rows = makeRows();
        rows.players[0].photo_path = '/a/photos/same.jpg';
        rows.players[1].photo_path = '/b/photos/same.jpg';
        rows.tournaments = [];
        const { dump, files } = relativizeDump(rows);
        expect(dump.players[0].photo_path).not.toBe(dump.players[1].photo_path);
        expect(new Set(files.map((f) => f.zipPath)).size).toBe(files.length);
    });

    it('keeps an unparseable state snapshot verbatim', () => {
        const rows = makeRows();
        rows.tournaments[0].state = 'not json {';
        const { dump } = relativizeDump(rows);
        expect(dump.tournaments[0].state).toBe('not json {');
    });
});

describe('absolutizeDump', () => {
    it('round-trips: relativize then absolutize lands under the destination userData', () => {
        const { dump } = relativizeDump(makeRows());
        const restored = absolutizeDump(dump, DST);

        expect(restored.players[0].photo_path).toBe(path.join(DST, 'photos', '111-aaa.jpg'));
        expect(restored.players[2].photo_path).toBeNull();

        const state = JSON.parse(restored.tournaments[0].state!);
        expect(state.tables[0].seats[0].player.photo_path).toBe(path.join(DST, 'photos', '111-aaa.jpg'));
        expect(state.unassignedPlayers[0].photo_path).toBe(path.join(DST, 'photos', '222-bbb.png'));

        const theme = JSON.parse(restored.settings[1].value);
        expect(theme.backgroundImage).toBe(path.join(DST, 'projector', '333-ccc.png'));
        expect(theme.logoPath).toBe(path.join(DST, 'projector', '444-ddd.svg'));

        // Everything that is not a media path survives untouched, ids included.
        expect(restored.players.map((p) => p.id)).toEqual([1, 2, 3]);
        expect(restored.tournaments[0].id).toBe(7);
        expect(restored.tournamentResults).toEqual(makeRows().tournamentResults);
        expect(restored.settings[0]).toEqual({ key: 'currency', value: 'EUR' });
    });

    it('drops paths that do not come from the archive', () => {
        const rows = makeRows();
        const { dump } = relativizeDump(rows);
        dump.players[0].photo_path = '/already/absolute.jpg';
        const restored = absolutizeDump(dump, DST);
        expect(restored.players[0].photo_path).toBeNull();
    });

    it('does not let dot segments escape the destination root', () => {
        const rows = makeRows();
        rows.players[0].photo_path = 'photos/..';
        const restored = absolutizeDump(rows, DST);
        expect(restored.players[0].photo_path).toBeNull();
    });
});

describe('manifest', () => {
    it('builds a valid manifest that validates', () => {
        const { dump } = relativizeDump(makeRows());
        const manifest = buildManifest(dump, '1.0.0');
        expect(manifest.format).toBe(BACKUP_FORMAT);
        expect(manifest.formatVersion).toBe(BACKUP_FORMAT_VERSION);
        expect(manifest.counts).toEqual({ players: 3, structures: 1, tournaments: 1, results: 1, settings: 2 });
        expect(() => validateManifest(manifest)).not.toThrow();
    });

    it('rejects a foreign or missing format id', () => {
        expect(() => validateManifest(null)).toThrow(/not a Deal me in backup/);
        expect(() => validateManifest({ format: 'other', formatVersion: 1 })).toThrow(/not a Deal me in backup/);
    });

    it('rejects a newer formatVersion but accepts older ones', () => {
        expect(() => validateManifest({ format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION + 1 })).toThrow(
            /newer version/,
        );
        expect(() => validateManifest({ format: BACKUP_FORMAT, formatVersion: 1 })).not.toThrow();
    });
});

describe('validateDump', () => {
    it('accepts a full dump unchanged', () => {
        const { dump } = relativizeDump(makeRows());
        expect(validateDump(JSON.parse(JSON.stringify(dump)))).toEqual(dump);
    });

    it('rejects a dump missing a table', () => {
        const { dump } = relativizeDump(makeRows());
        const bad = { ...dump } as Record<string, unknown>;
        delete bad.structures;
        expect(() => validateDump(bad)).toThrow(/missing the "structures" table/);
        expect(() => validateDump(null)).toThrow();
        expect(() => validateDump([])).toThrow();
    });

    it('fills defaults for columns missing from older exports', () => {
        const dump = validateDump({
            players: [{ id: 1, name: 'Old' }],
            structures: [{ id: 1, name: 'S' }],
            tournaments: [{ id: 1, name: 'T', status: 'archived' }],
            tournamentResults: [{ id: 1, tournament_id: 1, player_id: 1, place: 1 }],
            settings: [{ key: 'language' }],
        });
        expect(dump.players[0]).toEqual({
            id: 1,
            name: 'Old',
            nickname: null,
            email: null,
            photo_path: null,
            is_deleted: 0,
        });
        expect(dump.structures[0].starting_chips).toBe(0);
        expect(dump.tournaments[0].entry_fee).toBe(0);
        expect(dump.tournaments[0].currency).toBe('EUR');
        expect(dump.tournaments[0].structure_id).toBeNull();
        expect(dump.tournamentResults[0]).toMatchObject({ playtime_sec: 0, rebuys: 0, add_ons: 0, extra_paid: 0 });
        expect(dump.settings[0].value).toBe('');
    });

    it('rejects rows without a usable id', () => {
        const base = { players: [], structures: [], tournaments: [], tournamentResults: [], settings: [] };
        expect(() => validateDump({ ...base, players: [{ name: 'NoId' }] })).toThrow(/invalid id/);
        expect(() => validateDump({ ...base, tournamentResults: [{ id: 1, player_id: 1 }] })).toThrow(/invalid id/);
    });

    it('coerces fractional values out of INTEGER columns', () => {
        // SQLite stores 1.5 in an INTEGER-affinity column as REAL — fractions
        // must not reach place/playtime_sec/starting_chips.
        const dump = validateDump({
            players: [{ id: 1, name: 'A' }],
            structures: [{ id: 1, name: 'S', starting_chips: 1.5 }],
            tournaments: [{ id: 1, name: 'T', status: 'archived' }],
            tournamentResults: [{ id: 1, tournament_id: 1, player_id: 1, place: 1.5, playtime_sec: 3.7 }],
            settings: [],
        });
        expect(dump.structures[0].starting_chips).toBe(0);
        expect(dump.tournamentResults[0].place).toBe(0);
        expect(dump.tournamentResults[0].playtime_sec).toBe(0);
    });

    it('archives a running tournament that could not be reopened', () => {
        const base = { players: [], structures: [], tournamentResults: [], settings: [] };
        for (const bad of ['null', '[]', '42', '"x"', 'not json']) {
            const dump = validateDump({ ...base, tournaments: [{ id: 1, name: 'T', status: 'running', state: bad }] });
            expect(dump.tournaments[0]).toMatchObject({ status: 'archived', state: bad });
        }
        const readable = validateDump({ ...base, tournaments: [{ id: 1, name: 'T', status: 'running', state: '{}' }] });
        expect(readable.tournaments[0].status).toBe('running');
    });

    it('forgets references to structures that no longer exist', () => {
        const { dump } = relativizeDump(makeRows());
        dump.tournaments[0].structure_id = 99;
        dump.tournaments[0].structure_name = 'Deleted one';
        expect(validateDump(dump).tournaments[0]).toMatchObject({ structure_id: null, structure_name: 'Deleted one' });
    });
});

describe('validateReferentialIntegrity', () => {
    it('accepts a consistent dump unchanged', () => {
        const { dump } = relativizeDump(makeRows());
        expect(() => validateReferentialIntegrity(dump)).not.toThrow();
    });

    it('rejects result rows referencing missing tournaments or players', () => {
        const { dump } = relativizeDump(makeRows());
        dump.tournamentResults[0].tournament_id = 99;
        expect(() => validateReferentialIntegrity(dump)).toThrow(/missing tournament/);

        const { dump: d2 } = relativizeDump(makeRows());
        d2.tournamentResults[0].player_id = 99;
        expect(() => validateReferentialIntegrity(d2)).toThrow(/missing player/);
    });

    it('rejects duplicate primary keys, settings keys and (tournament, player) pairs', () => {
        const { dump } = relativizeDump(makeRows());
        dump.players.push({ ...dump.players[0] });
        expect(() => validateReferentialIntegrity(dump)).toThrow(/duplicate id/);

        const { dump: d2 } = relativizeDump(makeRows());
        d2.settings.push({ key: 'currency', value: 'USD' });
        expect(() => validateReferentialIntegrity(d2)).toThrow(/duplicate settings key/);

        const { dump: d3 } = relativizeDump(makeRows());
        d3.tournamentResults.push({ ...d3.tournamentResults[0], id: 2 });
        expect(() => validateReferentialIntegrity(d3)).toThrow(/duplicate result rows/);
    });
});

describe('relativizeDump guard', () => {
    it('refuses to pack media outside the given userData root', () => {
        const rows = makeRows(SRC);
        rows.players.push({
            id: 4,
            name: 'Eve',
            nickname: null,
            email: null,
            photo_path: '/home/other/secrets.txt',
            is_deleted: 0,
        });
        const { dump, files } = relativizeDump(rows, SRC);

        // In-root files are rewritten and packed; the out-of-root path is
        // left untouched and never added to the archive manifest.
        expect(dump.players[0].photo_path).toBe('photos/111-aaa.jpg');
        expect(dump.players[3].photo_path).toBe('/home/other/secrets.txt');
        expect(files.map((f) => f.zipPath)).not.toContain('photos/secrets.txt');
    });
});

describe('sanitizeZipEntryName', () => {
    it('accepts flat entries in the two media folders', () => {
        expect(sanitizeZipEntryName('photos/123-abc.jpg')).toEqual({ folder: 'photos', basename: '123-abc.jpg' });
        expect(sanitizeZipEntryName('projector/bg.png')).toEqual({ folder: 'projector', basename: 'bg.png' });
    });

    it('rejects traversal, absolute paths, nesting and foreign entries', () => {
        expect(sanitizeZipEntryName('../evil.sh')).toBeNull();
        expect(sanitizeZipEntryName('photos/../../evil.sh')).toBeNull();
        expect(sanitizeZipEntryName('photos/..')).toBeNull();
        expect(sanitizeZipEntryName('photos/sub/a.jpg')).toBeNull();
        expect(sanitizeZipEntryName('/etc/passwd')).toBeNull();
        expect(sanitizeZipEntryName('photos\\..\\evil.sh')).toBeNull();
        expect(sanitizeZipEntryName('manifest.json')).toBeNull();
        expect(sanitizeZipEntryName('data.json')).toBeNull();
    });
});

// Forge the size an archive declares for an entry, without touching its data, by
// rewriting the uncompressed-size field in both the central directory record and
// the local file header.
function declareSize(archivePath: string, entryName: string, size: number) {
    const buf = fs.readFileSync(archivePath);
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let pos = buf.readUInt32LE(eocd + 16);
    while (pos < eocd) {
        const nameLen = buf.readUInt16LE(pos + 28);
        if (buf.toString('utf-8', pos + 46, pos + 46 + nameLen) === entryName) {
            buf.writeUInt32LE(size, pos + 24);
            buf.writeUInt32LE(size, buf.readUInt32LE(pos + 42) + 22);
            fs.writeFileSync(archivePath, buf);
            return;
        }
        pos += 46 + nameLen + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
    }
    throw new Error(`entry not found: ${entryName}`);
}

describe('exportAllData / importAllData round-trip', () => {
    let srcDir: string;
    let dstDir: string;
    let archivePath: string;

    beforeEach(() => {
        vi.clearAllMocks();
        srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-src-'));
        dstDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-dst-'));
        archivePath = path.join(srcDir, 'backup.dmibak');
        for (const [rel, content] of [
            ['photos/111-aaa.jpg', 'img-alice'],
            ['photos/222-bbb.png', 'img-bob'],
            ['projector/333-ccc.png', 'img-bg'],
            ['projector/444-ddd.svg', 'img-logo'],
        ] as const) {
            const abs = path.join(srcDir, rel);
            fs.mkdirSync(path.dirname(abs), { recursive: true });
            fs.writeFileSync(abs, content);
        }
        vi.mocked(getAllRowsForExport).mockReturnValue(makeRows(srcDir));
        vi.mocked(app.getPath).mockReturnValue(dstDir);
    });

    afterEach(() => {
        fs.rmSync(srcDir, { recursive: true, force: true });
        fs.rmSync(dstDir, { recursive: true, force: true });
    });

    it('writes an archive that imports on a different userData with rewritten paths', () => {
        // Export runs against srcDir's userData (the source of the rows);
        // import targets dstDir — the mocked app.getPath('userData').
        exportAllData(archivePath, srcDir);
        expect(fs.existsSync(archivePath)).toBe(true);
        expect(fs.existsSync(archivePath + '.tmp')).toBe(false);

        const { safetyBackupPath } = importAllData(archivePath);

        // Media landed under the destination userData with original basenames.
        expect(fs.readFileSync(path.join(dstDir, 'photos', '111-aaa.jpg'), 'utf-8')).toBe('img-alice');
        expect(fs.readFileSync(path.join(dstDir, 'projector', '333-ccc.png'), 'utf-8')).toBe('img-bg');

        // The DB swap received rows identical to the source, paths re-rooted.
        expect(replaceAllData).toHaveBeenCalledTimes(1);
        const restored = vi.mocked(replaceAllData).mock.calls[0][0];
        expect(restored).toEqual(makeRows(dstDir));

        // A safety backup of the pre-import data was written first.
        expect(safetyBackupPath.startsWith(path.join(dstDir, 'backups'))).toBe(true);
        expect(fs.existsSync(safetyBackupPath)).toBe(true);
    });

    it('skips dangling media paths instead of aborting the export', () => {
        fs.unlinkSync(path.join(srcDir, 'photos', '222-bbb.png'));
        expect(() => exportAllData(archivePath, srcDir)).not.toThrow();
        expect(() => importAllData(archivePath)).not.toThrow();
        expect(fs.existsSync(path.join(dstDir, 'photos', '111-aaa.jpg'))).toBe(true);
        expect(fs.existsSync(path.join(dstDir, 'photos', '222-bbb.png'))).toBe(false);
    });

    it('skips media that exists but cannot be read instead of aborting the export', () => {
        // A directory passes existsSync but throws on readFileSync — the export
        // must still complete (and still pack the readable files).
        const photo = path.join(srcDir, 'photos', '111-aaa.jpg');
        fs.unlinkSync(photo);
        fs.mkdirSync(photo);
        expect(() => exportAllData(archivePath, srcDir)).not.toThrow();
        const zip = new AdmZip(archivePath);
        expect(zip.getEntry('photos/111-aaa.jpg')).toBeFalsy();
        expect(zip.getEntry('photos/222-bbb.png')).toBeDefined();
    });

    it('rejects a non-backup file without touching the database', () => {
        const bogus = path.join(srcDir, 'not-a-backup.dmibak');
        fs.writeFileSync(bogus, 'this is not a zip');
        expect(() => importAllData(bogus)).toThrow(/not a Deal me in backup/);
        expect(replaceAllData).not.toHaveBeenCalled();
    });

    it('rejects an archive from a newer format version before any write', () => {
        exportAllData(archivePath, srcDir);
        // Rewrite the manifest in place to claim a future version.
        const zip = new AdmZip(archivePath);
        const manifest = JSON.parse(zip.readAsText('manifest.json'));
        manifest.formatVersion = BACKUP_FORMAT_VERSION + 1;
        zip.updateFile('manifest.json', Buffer.from(JSON.stringify(manifest)));
        zip.writeZip(archivePath);

        expect(() => importAllData(archivePath)).toThrow(/newer version/);
        expect(replaceAllData).not.toHaveBeenCalled();
        expect(fs.existsSync(path.join(dstDir, 'photos', '111-aaa.jpg'))).toBe(false);
    });

    it('rejects a referentially-broken dump before overwriting any media file', () => {
        exportAllData(archivePath, srcDir);
        // Hand-edit data.json: a result referencing a player that does not
        // exist. replaceAllData would throw on the FK — validation must catch
        // it BEFORE the media extraction would clobber existing files.
        const zip = new AdmZip(archivePath);
        const dump = JSON.parse(zip.readAsText('data.json'));
        dump.tournamentResults[0].player_id = 99;
        zip.updateFile('data.json', Buffer.from(JSON.stringify(dump)));
        zip.writeZip(archivePath);

        fs.mkdirSync(path.join(dstDir, 'photos'), { recursive: true });
        fs.writeFileSync(path.join(dstDir, 'photos', '111-aaa.jpg'), 'original');

        expect(() => importAllData(archivePath)).toThrow(/missing player/);
        expect(replaceAllData).not.toHaveBeenCalled();
        expect(fs.readFileSync(path.join(dstDir, 'photos', '111-aaa.jpg'), 'utf-8')).toBe('original');
    });

    it('signals a media-extraction failure as committed (DB already swapped)', () => {
        exportAllData(archivePath, srcDir);
        // Occupy the destination projector path with a file so mkdirSync fails
        // during extraction — a disk-level failure after the DB transaction.
        fs.writeFileSync(path.join(dstDir, 'projector'), 'not a directory');

        expect(() => importAllData(archivePath)).toThrow(/could not be restored/);
        // The DB swap must have committed before the failure, which is why the
        // caller has to rehydrate rather than resume the previous singleton.
        expect(replaceAllData).toHaveBeenCalledTimes(1);
    });

    // importAllData checks the sizes the archive declares, so it relies on
    // adm-zip refusing to inflate an entry past them (GHSA-rcw4-f5rp-g42v,
    // fixed in 0.6.1).
    it('rejects a data.json that inflates past its declared size before any write', () => {
        exportAllData(archivePath, srcDir);
        const zip = new AdmZip(archivePath);
        // Trailing whitespace keeps the JSON valid: only the size is wrong.
        const padded = zip.readAsText('data.json') + ' '.repeat(2 * 1024 * 1024);
        zip.updateFile('data.json', Buffer.from(padded));
        zip.writeZip(archivePath);
        declareSize(archivePath, 'data.json', 0);

        expect(() => importAllData(archivePath)).toThrow(/data\.json/);
        expect(replaceAllData).not.toHaveBeenCalled();
    });

    it('does not write a media file that inflates past its declared size', () => {
        exportAllData(archivePath, srcDir);
        const zip = new AdmZip(archivePath);
        zip.updateFile('photos/111-aaa.jpg', Buffer.alloc(2 * 1024 * 1024));
        zip.writeZip(archivePath);
        declareSize(archivePath, 'photos/111-aaa.jpg', 0);

        expect(() => importAllData(archivePath)).toThrow(/could not be restored/);
        expect(fs.existsSync(path.join(dstDir, 'photos', '111-aaa.jpg'))).toBe(false);
    });

    it('refuses an archive that declares an unreasonable size', () => {
        const MB = 1024 * 1024;
        exportAllData(archivePath, srcDir);
        declareSize(archivePath, 'photos/111-aaa.jpg', 257 * MB);
        expect(() => importAllData(archivePath)).toThrow(/unexpectedly large entry/);

        // Each entry is allowed on its own, but together they exceed 1 GB.
        const zip = new AdmZip();
        const names = ['a', 'b', 'c', 'd', 'e'].map((n) => `photos/${n}.jpg`);
        for (const name of names) zip.addFile(name, Buffer.from('x'));
        zip.writeZip(archivePath);
        for (const name of names) declareSize(archivePath, name, 250 * MB);
        expect(() => importAllData(archivePath)).toThrow(/larger than 1 GB/);
        expect(replaceAllData).not.toHaveBeenCalled();
    });
});
