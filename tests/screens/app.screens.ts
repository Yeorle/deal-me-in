import { afterAll, test } from 'vitest';
import type { ElectronApplication, Page } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { CreateTournamentConfig, Language, Level, ProjectorTheme } from '../../shared/types';
import { accentPalettes } from '../../src/i18n/accents';
import { translate, type TranslationKey } from '../../src/i18n/translations';
import { launchApp, quitApp, root } from '../launch';

// Saves a picture of every screen of the built app in screens/, to look at before and after a
// change of the design. It compares nothing.
//
//   ONLY=projector ACCENT=slate npm run screens
//
// takes only the pictures with that word in their path, in that accent colour. Both can be
// left out.
//
// Names of buttons come from the translations and everything else goes through window.api,
// so a new layout does not break it.

const only = process.env.ONLY?.toLowerCase() ?? '';
const accent = process.env.ACCENT ?? '';
const folder = path.join(root, 'screens');

if (!fs.existsSync(path.join(root, 'dist-electron', 'main.js'))) {
    throw new Error('There is no built app to take pictures of. Run `npx vite build` first.');
}
if (accent && !(accent in accentPalettes)) {
    throw new Error(`ACCENT must be one of: ${Object.keys(accentPalettes).join(', ')}`);
}

// No windows in the way of whoever runs this, and the same pictures with or without a screen.
if (process.platform === 'linux') {
    delete process.env.DISPLAY;
    delete process.env.WAYLAND_DISPLAY;
}

type Size = [width: number, height: number];
const DEFAULT: Size = [1280, 860];
const MINIMUM: Size = [900, 600];
const EDITOR_DEFAULT: Size = [900, 700];
const EDITOR_MINIMUM: Size = [760, 480];
const PROJECTORS: Size[] = [
    [1920, 1080],
    [1024, 768],
    [2560, 1080],
];

// ----- Pictures

let count = 0;

afterAll(() => {
    if (only && count === 0) throw new Error(`No picture has "${only}" in its path.`);
    console.log(`${count} pictures in ${folder}`);
});

// Takes a picture in each of the sizes, such as screens/main-en-1280x860/players.png. It
// shows the whole page, also what has to be scrolled to, unless `visible` asks for what fits
// in the window.
type Shoot = (page: Page, name: string, part?: 'visible') => Promise<void>;

const camera =
    (window: string, sizes: Size[]): Shoot =>
    async (page, name, part) => {
        for (const [width, height] of sizes) {
            const file = path.join(`${window}-${width}x${height}`, `${name}.png`);
            if (!file.toLowerCase().includes(only)) continue;
            await page.setViewportSize({ width, height });
            await settle(page);
            if (part !== 'visible') await growToContent(page, width, height);
            await page.screenshot({ path: path.join(folder, file), animations: 'disabled' });
            count++;
        }
    };

// Waits until the page shows the current state. A page gets every change before the answer to
// a question it asks later, and has drawn it two frames after that.
const settle = (page: Page) =>
    page.evaluate(async () => {
        await window.api.getTournamentState();
        await document.fonts.ready;
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
        for (const element of document.querySelectorAll('*')) element.scrollTop = 0;
    });

// Makes the window as high as needed to see everything without scrolling. Parts of the page
// scroll, not the page itself; behind a dialog they do not matter.
async function growToContent(page: Page, width: number, height: number) {
    for (let previous = Infinity; ;) {
        const hidden = await page.evaluate(() => {
            const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
            return [top, ...top.querySelectorAll('*')]
                .filter((element) => /auto|scroll/.test(getComputedStyle(element).overflowY))
                .reduce((most, element) => Math.max(most, element.scrollHeight - element.clientHeight), 0);
        });
        if (hidden === 0 || hidden >= previous) return; // done, or a list of a fixed height
        previous = hidden;
        height += hidden;
        await page.setViewportSize({ width, height });
        await settle(page);
    }
}

// ----- The app

interface Session {
    app: ElectronApplication;
    page: Page; // the main window
    dataDir: string;
    t: (key: TranslationKey) => string;
}

// Runs an app of its own, with an empty data folder.
async function withApp(language: Language, use: (session: Session) => Promise<void>) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-screens-'));
    let app: ElectronApplication | undefined;
    try {
        app = await launchApp(dataDir);
        // The same draw every time, so that two runs can be compared.
        await app.evaluate(() => {
            let seed = 1;
            Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        });
        const page = await ready(await app.firstWindow());
        await page.evaluate(
            async ([language, accent]) => {
                await window.api.setSetting('language', language);
                if (accent) await window.api.setSetting('accentColor', accent);
            },
            [language, accent],
        );
        await use({ app, page, dataDir, t: (key) => translate(language, key) });
    } finally {
        if (app) await quitApp(app);
        fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
}

async function ready(page: Page): Promise<Page> {
    page.setDefaultTimeout(10_000);
    // Without a display, windows can start too small to show anything.
    await page.setViewportSize({ width: DEFAULT[0], height: DEFAULT[1] });
    await page.getByRole('main').waitFor();
    return page;
}

// For what the app does not let anyone change.
function changeDatabase(dataDir: string, change: (db: Database.Database) => void) {
    const db = new Database(path.join(dataDir, 'poker_manager.db'));
    try {
        change(db);
    } finally {
        db.close();
    }
}

const openProjector = ({ app, page }: Session) =>
    openWindow(app, () => page.evaluate(() => window.api.openProjector()));

async function openWindow(app: ElectronApplication, open: () => Promise<void>): Promise<Page> {
    const [page] = await Promise.all([app.waitForEvent('window'), open()]);
    return ready(page);
}

// Goes to a page of the main window and waits for something that it loads.
async function goTo(page: Page, route: string, text?: string) {
    await page.evaluate((route) => void (location.hash = `#${route}`), route);
    if (text) await page.getByRole('main').getByText(text).first().waitFor();
}

// Presses a button of the open dialog, or else of the page. Upper or lower case and what
// follows the name ("Bust: Phil Ivey") do not matter.
async function press(page: Page, name: string) {
    const dialog = page.getByRole('dialog');
    const place = (await dialog.count()) > 0 ? dialog.last() : page.getByRole('main');
    await place.getByRole('button', { name }).first().click();
    await page.mouse.move(0, 0); // a button under the mouse looks different
}

const dialogOpen = (page: Page) => page.getByRole('dialog').waitFor();

async function closeDialog(page: Page, button: string) {
    await press(page, button);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
}

// ----- Tournaments

const BREAK = { smallBlind: 0, bigBlind: 0, duration: 10, isBreak: true };
const LEVELS: Level[] = [
    { smallBlind: 25, bigBlind: 50, duration: 20 },
    { smallBlind: 50, bigBlind: 100, duration: 20 },
    { smallBlind: 75, bigBlind: 150, duration: 20 },
    BREAK,
    { smallBlind: 100, bigBlind: 200, ante: 25, duration: 20 },
    { smallBlind: 200, bigBlind: 400, ante: 50, duration: 20 },
    { smallBlind: 300, bigBlind: 600, ante: 75, duration: 20 },
    BREAK,
    { smallBlind: 500, bigBlind: 1000, ante: 100, duration: 20 },
    { smallBlind: 1000, bigBlind: 2000, ante: 200, duration: 20 },
];
const toPrizes = (amounts: number[]) => amounts.map((amount, i) => ({ place: i + 1, amount }));

// With the ten players of a new installation that makes 18.
const GUESTS = [
    'Zoé',
    'Ana Lima',
    'Marc-Antoine de la Rochefoucauld',
    'Bo Li',
    'Jürgen Weiß',
    'Inès Blanc',
    'Sam Okafor',
    'Kim van der Berg',
];

const addPlayers = (page: Page, names: string[]) =>
    page.evaluate(async (names) => {
        for (const name of names) {
            const email = `${name.split(' ')[0].toLowerCase()}@example.com`;
            await window.api.addPlayer({ name, nickname: '', email });
        }
    }, names);

const addStructure = (page: Page, name: string, levels: Level[]) =>
    page.evaluate((structure) => window.api.saveStructure(structure), {
        name,
        starting_chips: 20000,
        data: JSON.stringify(levels),
    });

const createTournament = (page: Page, config: Partial<CreateTournamentConfig> & { structureId: number }) =>
    page.evaluate(
        async (config) => {
            const playerIds = (await window.api.getPlayers()).map((player) => player.id);
            await window.api.createTournament({ ...config, playerIds });
        },
        {
            name: 'Friday Night Poker',
            tableCount: 2,
            maxPlayersPerTable: 8,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            entryFee: 20,
            lastEntryLevel: 4,
            rebuy: { price: 20, chips: 20000, lastLevel: 4 },
            addOn: { price: 10, chips: 10000, lastLevel: null },
            prizes: toPrizes([180, 110, 70]),
            ...config,
        },
    );

const switchTournament = (page: Page, id: number) => page.evaluate((id) => window.api.switchTournament(id), id);

const bust = (page: Page, howMany: number) =>
    page.evaluate(async (howMany) => {
        for (let i = 0; i < howMany; i++) {
            const { tables } = await window.api.getTournamentState();
            const seated = tables.flatMap((table) => table.seats.flatMap((seat) => seat.player ?? []));
            await window.api.bustPlayer(seated[(i * 5) % seated.length].id);
        }
    }, howMany);

// Three rebuys and an add-on, by those who are still in.
const buy = (page: Page) =>
    page.evaluate(async () => {
        const ids = (await window.api.getStandings()).map((row) => row.playerId);
        await window.api.buy(ids[0], 'rebuy', 0);
        await window.api.buy(ids[0], 'rebuy', 1);
        await window.api.buy(ids[3], 'rebuy', 0);
        await window.api.buy(ids[0], 'addOn', 0);
    });

// Tournaments that were played to the end, each with another winner.
async function addHistory({ page, dataDir }: Session, tournaments: Parameters<typeof createTournament>[1][]) {
    for (const [i, config] of tournaments.entries()) {
        await createTournament(page, config);
        await buy(page);
        await page.evaluate(async (first) => {
            const ids = (await window.api.getStandings()).map((row) => row.playerId);
            await window.api.finalizeTournament(
                [...ids.slice(first), ...ids.slice(0, first)],
                [],
                await window.api.getTournamentState(),
            );
        }, i * 2);
    }
    changeDatabase(dataDir, (db) =>
        db.exec(`
            UPDATE Tournaments SET start_date = datetime('2026-02-27 19:30:00', (id * 7) || ' days');
            UPDATE Tournaments SET end_date = datetime(start_date, '4 hours', '12 minutes');
            UPDATE TournamentResults SET playtime_sec = 15120 / (1 + place / 6.0)`),
    );
}

// Lets two hours pass in the tournament. This only works while it is not loaded, so no
// tournament is at the end: go on with switchTournament() and the id this returns.
async function passTwoHours({ page, dataDir }: Session, structureId: number): Promise<number> {
    const { id } = await page.evaluate(() => window.api.getTournamentState());
    await createTournament(page, { structureId, name: 'Side Event' });
    changeDatabase(dataDir, (db) => {
        const saved = db.prepare('SELECT state FROM Tournaments WHERE id = ?').pluck().get(id) as string;
        const tournament = JSON.parse(saved);
        tournament.elapsedTime = 127 * 60;
        tournament.bustedPlayers.forEach((player: { id: number }, i: number) => {
            tournament.bustElapsed[player.id] = (55 + i * 13) * 60;
        });
        db.prepare('UPDATE Tournaments SET state = ? WHERE id = ?').run(JSON.stringify(tournament), id);
        db.prepare("UPDATE Tournaments SET start_date = '2026-05-08 19:30:00' WHERE id >= ?").run(id);
    });
    await page.evaluate(() => window.api.stopTournament());
    return id!;
}

// Moves the clock forward to a level and to a time left in it.
const moveClock = (page: Page, level: number, timeLeft: number) =>
    page.evaluate(
        async ([level, timeLeft]) => {
            const { currentLevelIndex } = await window.api.getTournamentState();
            for (let i = currentLevelIndex; i < level; i++) await window.api.nextLevel(i);
            await window.api.setTimeLeft(timeLeft, level);
        },
        [level, timeLeft],
    );

// Everything the clock can show once the tournament has started. It is paused at the end.
async function showClock(page: Page, shoot: (name: string) => Promise<void>) {
    const start = () => page.evaluate(() => window.api.startTimer());
    const pause = () => page.evaluate(() => window.api.pauseTimer());
    await moveClock(page, 5, 754);
    await start();
    await shoot('running');
    await moveClock(page, 5, 45);
    await shoot('last-minute');
    await moveClock(page, 5, 545);
    await pause();
    await shoot('paused');
    await moveClock(page, 7, 400);
    await start();
    await shoot('break');
    await moveClock(page, LEVELS.length - 1, 920);
    await shoot('last-level');
    await pause();
}

// ----- What to take pictures of

const mainWindow = (language: Language, sizes: Size[], editorSizes: Size[]) =>
    withApp(language, async (session) => {
        const { app, page, dataDir, t } = session;
        const shoot = camera(`main-${language}`, sizes);

        await shoot(page, 'control-nothing-running');

        await addPlayers(page, GUESTS);
        const structureId = await addStructure(page, 'Friday Structure', LEVELS);
        const names = ['Spring Opener', 'Easter Special', 'Friday Night #12'];
        await addHistory(
            session,
            names.map((name) => ({ structureId, name })),
        );

        await press(page, t('controlPanel.newTournament'));
        await page.getByRole('dialog').getByText('Fedor Holz').waitFor();
        await shoot(page, 'dialog-new-tournament');
        await shoot(page, 'dialog-new-tournament-visible', 'visible');
        await closeDialog(page, t('common.cancel'));

        // 18 entries start at three tables. With four of them out, two tables of 8 are left.
        await createTournament(page, { structureId });
        await shoot(page, 'control-before-seating');
        await page.evaluate(() => window.api.randomizeSeating());
        await dialogOpen(page);
        await closeDialog(page, t('seatMoves.ok'));
        await bust(page, 4);
        await buy(page);
        await dialogOpen(page);
        await shoot(page, 'dialog-seat-moves');
        await closeDialog(page, t('seatMoves.ok'));
        await shoot(page, 'control-not-started');
        await press(page, t('manage.bust'));
        await dialogOpen(page);
        await shoot(page, 'dialog-bust-or-rebuy');
        await closeDialog(page, t('common.cancel'));

        const id = await passTwoHours(session, structureId);
        await page.getByText('Friday Night Poker').waitFor();
        await shoot(page, 'control-nothing-loaded');
        await switchTournament(page, id);
        await showClock(page, async (name) => {
            await shoot(page, `control-${name}`);
            if (name === 'running') await shoot(page, 'control-running-visible', 'visible');
        });
        await addPlayers(page, ['Nora Late', 'Émile Tard', 'Gus Behind']);
        await controlPanelParts(session, shoot, 'Phil Ivey');

        changeDatabase(dataDir, (db) =>
            db.exec("CREATE TRIGGER broken BEFORE UPDATE ON Tournaments BEGIN SELECT RAISE(ABORT, 'disk full'); END"),
        );
        await page.evaluate(async () => {
            const { currentLevelIndex } = await window.api.getTournamentState();
            await window.api.setTimeLeft(840, currentLevelIndex);
        });
        await shoot(page, 'control-save-failed');
        changeDatabase(dataDir, (db) => db.exec('DROP TRIGGER broken'));

        await page.evaluate(async () => {
            const { bustedPlayers } = await window.api.getTournamentState();
            for (const player of bustedPlayers.slice(2)) await window.api.unbustPlayer(player.id);
        });
        await shoot(page, 'control-waiting-for-seats');

        await createTournament(page, { structureId, name: 'Late Night Turbo' });
        await page.getByText('Friday Night Poker').waitFor();
        await shoot(page, 'control-other-tournaments');

        await otherPages(session, shoot, 'Phil Ivey', 'Easter Special');
        await goTo(page, '/settings');
        await shoot(page, 'settings');
        await goTo(page, '/projector-designer');
        await shoot(page, 'projector-designer');
        await page.evaluate(() =>
            window.api.setSetting(
                'projectorTheme',
                JSON.stringify({ backgroundColor: '#f4e9d8', textShadow: true, textOutline: true }),
            ),
        );
        await shoot(page, 'projector-designer-changed');
        await press(page, t('projectorDesigner.resetAll'));
        await dialogOpen(page);
        await shoot(page, 'dialog-reset-design');
        await closeDialog(page, t('common.cancel'));

        const editor = await openWindow(app, () =>
            page.evaluate((id) => window.api.openStructureEditor(id), structureId),
        );
        await editor.getByRole('textbox', { name: t('editor.structureName') }).waitFor();
        await camera(`editor-${language}`, editorSizes)(editor, 'structure-editor');
    });

// The tabs and dialogs of a tournament that is loaded and paused.
async function controlPanelParts({ page, t }: Session, shoot: Shoot, playerName: string, prefix = '') {
    await press(page, t('controlPanel.menuStructure'));
    await shoot(page, `${prefix}control-tab-structure`);
    await press(page, t('controlPanel.menuPrizes'));
    await shoot(page, `${prefix}control-tab-prizes`);
    await press(page, t('prizes.change'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-prizes`);
    await closeDialog(page, t('common.cancel'));
    await press(page, t('offers.button'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-offers`);
    await closeDialog(page, t('common.cancel'));
    await press(page, t('controlPanel.menuPlayers'));

    // Someone who is out and had bought something.
    await page.evaluate(async () => {
        const { tables } = await window.api.getTournamentState();
        const { id } = tables[0].seats.find((seat) => seat.player)!.player!;
        await window.api.buy(id, 'rebuy', 0);
        await window.api.bustPlayer(id);
    });
    await shoot(page, `${prefix}control-busted-after-rebuy`);
    await press(page, t('manage.unbust'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-unbust`);
    await closeDialog(page, t('common.cancel'));

    await press(page, t('manage.bust'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-bust`);
    await closeDialog(page, t('common.cancel'));

    await press(page, t('lateEntry.title'));
    await page.getByRole('dialog').getByText(t('lateEntry.newPlayer')).waitFor();
    await shoot(page, `${prefix}dialog-add-players`);
    await closeDialog(page, t('common.cancel'));

    await press(page, t('manage.more'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-player`);
    await closeDialog(page, t('common.close'));

    await press(page, t('undo.button'));
    await dialogOpen(page);
    await shoot(page, `${prefix}dialog-undo`);
    await closeDialog(page, t('common.cancel'));

    await press(page, t('controlPanel.terminate'));
    await page.getByRole('dialog').getByText(playerName).waitFor();
    await shoot(page, `${prefix}dialog-finalize`);
    await shoot(page, `${prefix}dialog-finalize-visible`, 'visible');
    await closeDialog(page, t('common.cancel'));
}

// The pages that show what is stored.
async function otherPages({ page }: Session, shoot: Shoot, playerName: string, tournamentName: string, prefix = '') {
    const [player, tournament] = await page.evaluate(
        async ([playerName, tournamentName]) => [
            (await window.api.getPlayers()).find((p) => p.name === playerName)!.id,
            (await window.api.getArchivedTournaments()).find((t) => t.name === tournamentName)!.id,
        ],
        [playerName, tournamentName],
    );
    await goTo(page, '/players', playerName);
    await shoot(page, `${prefix}players`);
    await goTo(page, `/players/${player}`, tournamentName);
    await shoot(page, `${prefix}player-profile`);
    await goTo(page, '/history', tournamentName);
    await shoot(page, `${prefix}history`);
    await goTo(page, `/history/${tournament}`, playerName);
    await shoot(page, `${prefix}history-result`);
    await goTo(page, '/structure', 'Deep Stack');
    await shoot(page, `${prefix}structures`);
}

// Designs an operator could choose. The image has light and dark parts.
const IMAGE = path.join(root, 'public', 'default_avatar.jpg');
const THEMES: Record<string, Partial<ProjectorTheme>> = {
    light: { backgroundColor: '#ffffff', textColor: '#000000' },
    colourful: { backgroundColor: '#1b2fb0', textColor: '#ffe600' },
    grey: { backgroundColor: '#808080', textColor: '#ffffff' },
    image: { backgroundType: 'image', textShadow: true, textOutline: true },
};

const projectorWindow = (language: Language) =>
    withApp(language, async (session) => {
        const { page } = session;
        const projector = await openProjector(session);
        const shoot = camera(`projector-${language}`, PROJECTORS);

        await shoot(projector, 'idle');
        await addPlayers(page, GUESTS);
        const structureId = await addStructure(page, 'Friday Structure', LEVELS);
        await createTournament(page, { structureId });
        await page.evaluate(() => window.api.randomizeSeating());
        await bust(page, 4);
        await buy(page);
        await shoot(projector, 'not-started');
        await switchTournament(page, await passTwoHours(session, structureId));
        await showClock(page, (name) => shoot(projector, name));

        const image = await page.evaluate((file) => window.api.importProjectorImage(file), IMAGE);
        for (const [name, theme] of Object.entries(THEMES)) {
            await page.evaluate((theme) => window.api.setSetting('projectorTheme', JSON.stringify(theme)), {
                ...theme,
                backgroundImage: image,
            });
            // Paused, only the prizes are in the colours of the operator.
            await shoot(projector, `theme-${name}-paused`);
            await page.evaluate(() => window.api.startTimer());
            await shoot(projector, `theme-${name}`);
            await page.evaluate(() => window.api.pauseTimer());
        }
        await page.evaluate(() => window.api.setSetting('projectorTheme', '{}'));
        // Without a choice, it follows the app.
        for (const name of ['pine', 'terracotta', 'plum', 'charcoal']) {
            await page.evaluate((name) => window.api.setSetting('accentColor', name), name);
            await page.evaluate(() => window.api.startTimer());
            await shoot(projector, `accent-${name}`);
            await page.evaluate(() => window.api.pauseTimer());
        }
        await page.evaluate((name) => window.api.setSetting('accentColor', name), accent || 'slate');

        await page.evaluate(() => window.api.setProjectorView('seats'));
        await shoot(projector, 'seats');
        await page.evaluate(() => window.api.setProjectorView('clock'));

        const prizes = toPrizes([400, 250, 160, 100, 75, 50, 40, 30, 20, 15]);
        await createTournament(page, { structureId, prizes });
        await shoot(projector, 'ten-prizes');
        await createTournament(page, { structureId, prizes: [] });
        await moveClock(page, LEVELS.length - 1, 1);
        await page.evaluate(() => window.api.startTimer());
        await projector.getByText('00:02').first().waitFor(); // the total time
        await shoot(projector, 'after-last-level');
    });

// Names, amounts and lists as long as they can get, in both windows.
const hardCases = () =>
    withApp('en', async (session) => {
        const { page, t } = session;
        const shoot = camera('main-en', [DEFAULT, MINIMUM]);

        const firstNames = ['Maximiliane', 'Bartholomew', 'Wolfeschlegelsteinhausenbergerdorff', 'Jo'];
        const players = Array.from({ length: 38 }, (_, i) =>
            `${firstNames[i % 4]}-${i + 10} Featherstonehaugh-Cholmondeley Smythe`.slice(0, 40),
        );
        const name = 'International Championship of the Whole Neighbourhood, 2026.'; // 60 characters
        const level = { smallBlind: 150000, bigBlind: 300000, ante: 300000, duration: 200 };
        const prizes = toPrizes(Array.from({ length: 12 }, (_, i) => Math.round(1234567 / 1.6 ** i) + 0.55));

        await page.evaluate(() => window.api.setSetting('currency', 'CHF'));
        await addPlayers(page, players);
        const structureId = await addStructure(page, name.toUpperCase(), Array<Level>(12).fill(level));
        // Six tables stay six tables, however many are out.
        const tables = { tableCount: 6, autoMerge: false, autoBalance: false };
        const config = { structureId, name, prizes, entryFee: 12345.55, ...tables };
        await addHistory(session, [config]);
        await createTournament(page, config);
        await page.evaluate(() => window.api.randomizeSeating());
        await dialogOpen(page);
        await shoot(page, 'hard-dialog-seat-moves');
        await closeDialog(page, t('seatMoves.ok'));
        await bust(page, 5);
        await switchTournament(page, await passTwoHours(session, structureId));

        const projector = await openProjector(session);
        await moveClock(page, 9, 7500);
        await page.evaluate(() => window.api.startTimer());
        await shoot(page, 'hard-control-running');
        await shoot(page, 'hard-control-running-visible', 'visible');
        await camera('projector-en', PROJECTORS)(projector, 'hard-running');
        await page.evaluate(() => window.api.pauseTimer());

        await controlPanelParts(session, shoot, players[0], 'hard-');
        await otherPages(session, shoot, players[0], name, 'hard-');
    });

// Each has an app of its own, so they can run at once.
test.concurrent('main window, English', () => mainWindow('en', [DEFAULT, MINIMUM], [EDITOR_DEFAULT, EDITOR_MINIMUM]));
test.concurrent('main window, French', () => mainWindow('fr', [DEFAULT], [EDITOR_DEFAULT]));
test.concurrent('projector, English', () => projectorWindow('en'));
test.concurrent('projector, French', () => projectorWindow('fr'));
test.concurrent('hard cases', hardCases);
