import { test, expect, beforeEach, afterEach } from 'vitest';
import type { ElectronApplication, Locator, Page } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Language, TournamentState } from '../../shared/types';
import { translate } from '../../src/i18n/translations';
import { launchApp, quitApp, root, systemArgs } from '../launch';

// Plays a short tournament in the real app, through the real interface. It covers
// what the unit tests cannot see: startup, the preload bridge, IPC, SQLite and the
// production bundle.
//
// By default it runs the build in dist-electron/. Set SMOKE_APP to the executable
// of a packaged build to test that instead, as CI does.

let dataDir: string;
let app: ElectronApplication | undefined;
const problems: string[] = [];

// Without a display, windows can start too small to click in. A new window has no
// address until its page starts loading, so wait for it.
const resize = (urlPart: string) =>
    expect
        .poll(
            () =>
                app!.evaluate(({ BrowserWindow }, part) => {
                    const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(part));
                    window?.setFullScreen(false);
                    window?.setContentSize(1280, 900);
                    return !!window;
                }, urlPart),
            { timeout: 10_000 },
        )
        .toBe(true);

async function launch(appFolder = root, systemLanguage: Language = 'en'): Promise<Page> {
    app = await launchApp(dataDir, { appFolder, systemLocale: systemLanguage });
    const page = await app.firstWindow();
    page.setDefaultTimeout(10_000);
    // In every window. What the content security policy blocks is an error in the console.
    app.context().on('weberror', (e) => problems.push(`page error: ${e.error().message}`));
    app.context().on('console', (m) => {
        if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
    });
    await resize('index.html');
    // With and without a tournament.
    await button(page, translate(systemLanguage, 'controlPanel.newTournament')).waitFor();
    return page;
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
// Buttons that say who they are for, such as "Bust: Daniel Negreanu".
const buttonsFor = (page: Page | Locator, action: string) =>
    page.getByRole('button', { name: new RegExp(`^${action}: `) });
const state = (page: Page) => page.evaluate(() => window.api.getTournamentState());

// The keyboard must not start at the top of the window again after an action.
const expectFocusIsKept = (page: Page) =>
    expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);

const seating = (s: TournamentState) => s.tables.map((t) => t.seats.map((seat) => seat.player?.id ?? null));

// Answers the system's dialogs, which a test cannot click.
const chooseFile = (file: string) =>
    app!.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
        dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
        dialog.showMessageBox = (...args: unknown[]) => {
            Object.assign(globalThis, { shownMessage: args.at(-1) });
            return Promise.resolve({ response: 0, checkboxChecked: false });
        };
    }, file);

async function bustFirstSeatedPlayer(page: Page) {
    await buttonsFor(page, 'Bust').first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Bust' }).click();
}

beforeEach(() => {
    problems.length = 0;
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-smoke-'));
});

afterEach(async () => {
    if (app) await quitApp(app);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test('a tournament can be created, played, resumed after a crash and saved', async () => {
    let page = await launch();

    // Create: all 10 demo players are preselected.
    await button(page, 'New tournament').click();
    await page.getByPlaceholder('e.g. Friday Night Poker').fill('Smoke Night');
    await page.getByLabel('Number of tables').fill('2');
    await page.getByLabel('Max players / table').fill('5'); // full tables, so one bust moves nobody
    // Typed, not filled in: a comma used to get lost on an English system.
    await page.getByRole('switch', { name: 'Rebuys' }).click();
    await page.getByText('Enter what a rebuy or an add-on costs').waitFor();
    await page.getByLabel('Entry fee').click();
    await page.keyboard.type('7,50');
    await page.getByLabel('Prize: 1st').fill('1,000'); // one, or a thousand?
    await page.getByText('Enter amounts like 20 or 7.50.').waitFor();
    expect(await button(page, 'Create tournament').isDisabled()).toBe(true);
    await page.getByLabel('Prize: 1st').fill('75');
    // It suggested the starting chips, and the entry fee as soon as that was there.
    const rebuys = page.getByRole('group', { name: 'Rebuys' });
    expect(await rebuys.getByLabel('Price').inputValue()).toBe('7.5');
    expect(await rebuys.getByLabel('Chips').inputValue()).toBe('10000');
    await rebuys.getByLabel('Until the end of level').fill('1');
    await button(page, 'Create tournament').click();

    // The clock cannot start while anyone needs a seat, and the button says so.
    await button(page, 'Randomize').waitFor();
    expect(await button(page, 'Play').isDisabled()).toBe(true);
    const reason = (await button(page, 'Play').getAttribute('aria-describedby'))!;
    expect(await page.locator(`[id="${reason}"]`).innerText()).toBe('10 players need a seat');

    // Seat everyone and start the clock.
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();
    await button(page, 'Play').click();
    await expect.poll(async () => (await state(page)).elapsedTime, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);

    // Closing the laptop pauses the clock.
    await app!.evaluate(({ powerMonitor }) => {
        powerMonitor.emit('suspend');
    });
    await button(page, 'Play').click();

    await bustFirstSeatedPlayer(page);
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(9);

    // It was a mistake. One click takes it back, seat included, and the clock runs on.
    const beforeUndo = await state(page);
    await button(page, 'Undo: Bust ' + beforeUndo.bustedPlayers[0].name).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(10);
    const afterUndo = await state(page);
    expect(afterUndo.isPaused).toBe(false);
    expect(afterUndo.elapsedTime).toBeGreaterThanOrEqual(beforeUndo.elapsedTime);
    expect(afterUndo.unassignedPlayers).toEqual([]);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await bustFirstSeatedPlayer(page);
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(9);

    // Someone sits in the wrong place: move them to the free seat, by dragging and by choosing.
    const freeSeat = page.getByRole('listitem').filter({ hasText: 'Empty' });
    const [dragged] = (await state(page)).tables[1].seats;
    const seatOf = async (id: number) =>
        seating(await state(page)).flatMap((seats, t) => (seats.includes(id) ? [[t + 1, seats.indexOf(id) + 1]] : []));
    await page.getByRole('listitem').filter({ hasText: dragged.player!.name }).dragTo(freeSeat);
    await expect.poll(() => seatOf(dragged.player!.id)).toEqual([[1, 1]]);
    await button(page, `More: ${dragged.player!.name}`).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Table 2, seat 1' }).click();
    await expect.poll(() => seatOf(dragged.player!.id)).toEqual([[2, 1]]);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    expect((await state(page)).isPaused).toBe(false);

    // They come back and get a seat without dragging. The operator chose that seat, so no
    // message about it covers the screen.
    await buttonsFor(page, 'Unbust').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Unbust' }).click();
    await buttonsFor(page, 'Seat…').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Table 1, seat 1' }).click();
    await expect.poll(async () => (await state(page)).unassignedPlayers).toEqual([]);
    expect((await state(page)).tables[0].seats[0].player).not.toBeNull();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await bustFirstSeatedPlayer(page);
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(9);

    // Un-bust by mistake, then correct it.
    await buttonsFor(page, 'Unbust').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Unbust' }).click();
    await expect.poll(async () => (await state(page)).unassignedPlayers.length).toBe(1);
    await expectFocusIsKept(page);
    await buttonsFor(page.getByRole('listitem').filter({ hasText: 'Seat…' }), 'Bust').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Bust' }).click();
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(9);

    // Someone who is playing cannot be deleted from the roster.
    await page.getByRole('link', { name: 'Players' }).click();
    await buttonsFor(page, 'Delete').first().click();
    await page.getByRole('dialog').getByRole('checkbox').check();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm delete' }).click();
    await page.getByText('This player is in a running tournament (Smoke Night).', { exact: false }).waitFor();

    // Someone arrives late who has never been here before. They get a seat, and the clock runs on.
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Control panel' }).click();
    await button(page, 'Add players').click();
    await page.getByRole('dialog').getByText('Everyone on your roster is in this tournament.').waitFor();
    await page.getByLabel('Someone new').fill('Late Lena');
    await button(page, 'Add 1 player').click();
    await expect.poll(async () => (await state(page)).totalEntries).toBe(11);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    // They lose everything and buy in again right away: they keep their place.
    await buttonsFor(page, 'Bust').last().click();
    // A worn mouse clicks twice within milliseconds. That is one rebuy.
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Rebuy' })
        .evaluate((rebuy: HTMLElement) => {
            rebuy.click();
            rebuy.click();
        });
    await expect.poll(async () => (await state(page)).purchases.length).toBe(1);
    expect(await state(page)).toMatchObject({ playersRemaining: 10, totalChips: 120000 });
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByRole('listitem').getByText('1 rebuy', { exact: true }).waitFor();
    await page.getByRole('status').getByText('Rebuy recorded', { exact: false }).waitFor({ state: 'attached' });
    expect((await state(page)).purchases).toHaveLength(1);
    // One that was recorded by mistake can be removed later, and that can be undone.
    await buttonsFor(page, 'More').last().click();
    await button(page, 'Remove: Rebuy').click();
    await expect.poll(async () => (await state(page)).purchases).toEqual([]);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: /^Undo: Remove what / }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await state(page)).purchases.length).toBe(1);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    // More is paid, and the prizes change with it.
    await button(page, 'Prizes').click();
    await page.getByText('€90', { exact: true }).waitFor();
    await button(page, 'Change prizes').click();
    await page.getByLabel('Prize: 1st').fill('82.50');
    await button(page, 'Save').click();
    await expect.poll(async () => (await state(page)).prizes).toEqual([{ place: 1, amount: 82.5 }]);
    await button(page, 'Undo: Change prizes').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await state(page)).prizes).toEqual([{ place: 1, amount: 75 }]);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await button(page, 'Players').click();
    await button(page, 'Seat…: Late Lena').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Table 1, seat 1' }).click();
    await expect.poll(async () => (await state(page)).unassignedPlayers).toEqual([]);
    expect((await state(page)).playersRemaining).toBe(10);
    await bustFirstSeatedPlayer(page);
    await expect.poll(async () => (await state(page)).playersRemaining).toBe(9);
    const beforeCrash = await state(page);

    // The app dies without warning. Nothing already done may be lost. Ask the app for
    // its process id: on Windows, app.process() is the shell Playwright starts it from.
    const exited = new Promise((resolve) => app!.process().once('exit', resolve));
    process.kill(await app!.evaluate(() => process.pid), 'SIGKILL');
    await exited;
    page = await launch();
    await button(page, 'Play').waitFor();
    const afterCrash = await state(page);
    expect(afterCrash).toMatchObject({ name: 'Smoke Night', playersRemaining: 9, isPaused: true });
    expect(seating(afterCrash)).toEqual(seating(beforeCrash));
    expect(afterCrash.bustedPlayers.map((p) => p.id)).toEqual(beforeCrash.bustedPlayers.map((p) => p.id));

    // The projector opens in its own window.
    const [projector] = await Promise.all([app!.waitForEvent('window'), button(page, 'Open projector').click()]);
    await resize('#/projector');
    await projector.getByText('Smoke Night').waitFor();
    await button(page, 'Close projector').click();
    await button(page, 'Open projector').waitFor();

    // Save the results and read them back from the history.
    await button(page, 'Terminate').click();
    await button(page, 'Save results & archive').click();
    await page.getByText('No tournament is open.').waitFor();
    await page.getByRole('link', { name: 'History' }).click();
    await page.getByText('Smoke Night').click();
    await page.getByText('Standings', { exact: false }).waitFor();
    await page.getByRole('cell', { name: '+€67.50' }).waitFor(); // decimals only when there are any
    await page.getByRole('cell', { name: '€75', exact: true }).waitFor();

    const [saved] = await page.evaluate(() => window.api.getArchivedTournaments());
    expect(saved).toMatchObject({ name: 'Smoke Night', player_count: 11, prize_pool: 75, entry_fee: 7.5 });
    const results = await page.evaluate((id) => window.api.getTournamentResults(id), saved.id);
    expect(results!.results.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(results!.results[0].prize).toBe(75);
    expect(results!.results.reduce((sum, r) => sum + r.extra_paid, 0)).toBe(7.5);
    await page.getByRole('row').getByText('1 rebuy', { exact: true }).waitFor();
    expect(results!.results[10].player_id).toBe(beforeCrash.bustedPlayers[0].id);

    expect(problems).toEqual([]);
});

test('several tournaments can be open, and ending one leads back to the others', async () => {
    const page = await launch();
    const create = async (name: string, tables: string) => {
        await button(page, 'New tournament').click();
        await page.getByPlaceholder('e.g. Friday Night Poker').fill(name);
        const count = page.getByLabel('Number of tables');
        await count.fill(tables);
        // Scrolling with the pointer over a focused field must not change it. Small steps,
        // as from a trackpad: Chromium ignores large ones here.
        await count.hover();
        for (let i = 0; i < 20; i++) {
            await page.mouse.wheel(0, 4);
            await page.waitForTimeout(20);
        }
        expect(await count.inputValue()).toBe(tables);
        await button(page, 'Create tournament').click();
        await expect.poll(async () => (await state(page)).name).toBe(name);
    };

    await create('Main Event', '3');
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();
    expect((await state(page)).tables).toHaveLength(3);

    await create('Side Event', '2');
    await button(page, 'Terminate').click();
    await button(page, 'Archive without results').click();
    await page
        .getByRole('dialog', { name: 'Archive without results?' })
        .getByRole('button', { name: 'Archive without results' })
        .click();
    await page.getByText('No tournament is open.').waitFor();

    await buttonsFor(page, 'Open').click();
    await expect.poll(async () => (await state(page)).name).toBe('Main Event');
    expect((await state(page)).tables).toHaveLength(3);

    // The projector stays open after the last tournament, without a clock at zero.
    const [projector] = await Promise.all([app!.waitForEvent('window'), button(page, 'Open projector').click()]);
    await resize('#/projector');
    projector.setDefaultTimeout(10_000);
    await projector.getByText('Main Event').waitFor();
    expect(await projector.locator('body').innerText()).toMatch(/blinds/i);
    // After the last level the blinds stay, and there is nothing to announce as next.
    await page.evaluate(async () => {
        const { levels, currentLevelIndex } = await window.api.getTournamentState();
        for (let i = currentLevelIndex; i < levels.length - 1; i++) await window.api.nextLevel(i);
        await window.api.setTimeLeft(1, levels.length - 1);
        await window.api.startTimer();
    });
    await expect.poll(async () => (await state(page)).elapsedTime, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
    expect(await state(page)).toMatchObject({ isPaused: false, timeLeftInLevel: 0 });
    const text = await projector.locator('body').innerText();
    expect(text).toMatch(/last level/i);
    expect(text).toContain('00:00');
    await page.evaluate(() => window.api.stopTournament());
    await projector.getByText('Main Event').waitFor({ state: 'detached' });
    await projector.getByText(/^\d\d:\d\d$/).waitFor(); // the time of day
    expect(await projector.locator('body').innerText()).not.toMatch(/blind/i);
    expect(problems).toEqual([]);
});

test('failures are shown, and a broken window recovers', async () => {
    const page = await launch();
    await button(page, 'New tournament').click();
    await page.getByPlaceholder('e.g. Friday Night Poker').fill('Bad Luck');
    await button(page, 'Create tournament').click();
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();

    // From here on the database refuses to store tournaments.
    const db = new Database(path.join(dataDir, 'poker_manager.db'));
    db.exec("CREATE TRIGGER broken BEFORE UPDATE ON Tournaments BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    const warning = page.getByText('Changes are not being saved', { exact: false });
    await button(page, 'Play').click();
    await warning.waitFor();
    await button(page, 'Pause').click();

    await button(page, 'Terminate').click();
    await button(page, 'Save results & archive').click();
    await page.getByText('The tournament could not be archived.', { exact: false }).waitFor();
    expect((await state(page)).isActive).toBe(true);
    await button(page, 'Cancel').click();

    // Someone comes late. The database does not know yet, but they cannot be deleted.
    const lateId = await page.evaluate(async () => {
        const id = await window.api.addPlayer({ name: 'Late Lena', nickname: '', email: '' });
        await window.api.enterPlayers([id]);
        return id;
    });
    const tryToDelete = () => page.evaluate((id) => window.api.deletePlayer(id), lateId);
    expect(await tryToDelete()).toEqual({ deleted: false, runningTournaments: ['Bad Luck'] });
    db.exec('DROP TRIGGER broken');
    db.close();
    expect(await tryToDelete()).toEqual({ deleted: false, runningTournaments: ['Bad Luck'] });
    await button(page, 'Undo: Add Late Lena').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    expect(await tryToDelete()).toMatchObject({ deleted: true });
    await button(page, 'Play').click();
    await warning.waitFor({ state: 'detached' });

    // A screen that cannot render says so and can be reloaded.
    const inMain = (action: 'badState' | 'crash') =>
        app!.evaluate(({ BrowserWindow }, what) => {
            const contents = BrowserWindow.getAllWindows()[0].webContents;
            if (what === 'crash') contents.forcefullyCrashRenderer();
            else
                contents.send('onTournamentState', {
                    isActive: true,
                    levels: [],
                    tables: 'not a list',
                    unassignedPlayers: [],
                    bustedPlayers: [],
                });
        }, action);
    await inMain('badState');
    await button(page, 'Reload').click();
    await page.getByText('Bad Luck').waitFor();

    // A page whose process dies is loaded again, and the tournament is still there.
    await inMain('crash');
    await expect
        .poll(
            () =>
                app!.evaluate(({ BrowserWindow }) =>
                    Promise.race([
                        BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('document.body.innerText'),
                        new Promise((resolve) => setTimeout(resolve, 500, 'no answer')), // a dead page never replies
                    ]),
                ),
            { timeout: 10_000 },
        )
        .toContain('Bad Luck');
});

test('the roster works with the keyboard alone, and says when it cannot be loaded', async () => {
    const page = await launch();

    // A dialog takes the keyboard, closes with Escape and gives the focus back.
    const newTournament = button(page, 'New tournament');
    await page.getByRole('link', { name: 'Players' }).click();
    const deleteButton = page.getByRole('button', { name: 'Delete: Daniel Negreanu' });
    await deleteButton.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Delete Daniel Negreanu?' });
    await dialog.waitFor();
    for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.evaluate(() => (document.activeElement as HTMLElement).blur()); // Escape works even so
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    expect(await deleteButton.evaluate((b) => b === document.activeElement)).toBe(true);

    // A player opens from the keyboard, and changes are saved.
    await page.getByRole('link', { name: 'Daniel Negreanu' }).press('Enter');
    await page.getByRole('heading', { name: 'Player info' }).waitFor(); // the roster has the same fields
    await page.getByLabel('Nickname').fill('Kid Poker II');
    await page.getByLabel('Nickname').press('Enter');
    await page.getByText('Saved', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Back to players' }).press('Enter');
    await page.getByText('Kid Poker II').waitFor();

    // An empty name is refused and explained; a complete one is added.
    await button(page, 'Add player').click();
    await page.getByText('A name is required.').waitFor();
    await page.getByLabel('Name', { exact: false }).first().fill('New Face');
    await button(page, 'Add player').click();
    await page.getByRole('link', { name: 'New Face' }).waitFor();
    expect(problems).toEqual([]);

    // A roster that cannot be read is not an empty roster.
    const db = new Database(path.join(dataDir, 'poker_manager.db'));
    db.exec('ALTER TABLE Players RENAME TO Hidden');
    await page.getByRole('link', { name: 'Control panel' }).click();
    await newTournament.waitFor();
    await page.getByRole('link', { name: 'Players' }).click();
    await page.getByText('This could not be loaded.').waitFor();
    db.exec('ALTER TABLE Hidden RENAME TO Players');
    db.close();
    await button(page, 'Try again').click();
    await page.getByRole('link', { name: 'New Face' }).waitFor();
});

test('the app speaks the language of the system until another one is chosen', async () => {
    let page = await launch(root, 'fr');
    const menu = () => app!.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items[0].label);
    if (process.platform !== 'darwin') expect(await menu()).toBe('Fichier');

    // Also in the very first texts it shows.
    await page.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { seen });
        const look = () => {
            const text = document.querySelector('nav')?.innerText;
            if (text && !seen.includes(text)) seen.push(text);
        };
        new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true });
    });
    await page.reload();
    await button(page, 'Nouveau tournoi').waitFor();
    const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain('Paramètres');

    // Nothing is stored before the operator chooses.
    const storedLanguage = () => {
        const db = new Database(path.join(dataDir, 'poker_manager.db'), { readonly: true });
        try {
            return db.prepare("SELECT value FROM Settings WHERE key = 'language'").pluck().get();
        } finally {
            db.close();
        }
    };
    await page.getByRole('link', { name: 'Paramètres' }).click();
    expect(await button(page, 'Français').getAttribute('aria-pressed')).toBe('true');
    await button(page, 'Prune').click(); // another setting
    await expect.poll(() => button(page, 'Prune').getAttribute('aria-pressed')).toBe('true');
    await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
    expect(storedLanguage()).toBeUndefined();
    const backup = path.join(dataDir, 'test.dmibak');
    await chooseFile(backup);
    await page.evaluate(() => window.api.exportData());

    await button(page, 'English').click();
    await page.getByRole('heading', { name: 'Settings' }).waitFor();
    if (process.platform !== 'darwin') expect(await menu()).toBe('File');
    expect(storedLanguage()).toBe('en');
    await quitApp(app!);
    app = await launchApp(dataDir, { systemLocale: 'fr' });
    page = await app.firstWindow();
    await button(page, 'New tournament').waitFor({ timeout: 10_000 });

    // Nothing was chosen in that backup, so the system decides again.
    await chooseFile(backup);
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.api.importData())]);
    await button(page, 'Nouveau tournoi').waitFor({ timeout: 10_000 });
    if (process.platform !== 'darwin') expect(await menu()).toBe('Fichier');
    expect(problems).toEqual([]);
});

test('the control panel opens where it was, also after a crash', async () => {
    const inWindow = (action: 'read' | 'move' | 'maximize') =>
        app!.evaluate(({ BrowserWindow, screen }, action) => {
            const window = BrowserWindow.getAllWindows()[0];
            const { workArea } = screen.getPrimaryDisplay();
            if (action === 'move') {
                const [width, height] = window.getMinimumSize();
                window.setBounds({ x: workArea.x + 30, y: workArea.y + 20, width: width + 10, height: height + 5 });
            }
            if (action === 'maximize') window.maximize();
            return { ...window.getNormalBounds(), isMaximized: window.isMaximized() };
        }, action);
    const stored = () => {
        const db = new Database(path.join(dataDir, 'poker_manager.db'), { readonly: true });
        try {
            const row = db.prepare("SELECT value FROM Settings WHERE key = 'controlPanelPlace'").pluck().get();
            return JSON.parse((row as string | undefined) ?? 'null') as unknown;
        } finally {
            db.close();
        }
    };
    const crash = async () => {
        const exited = new Promise((resolve) => app!.process().once('exit', resolve));
        process.kill(await app!.evaluate(() => process.pid), 'SIGKILL');
        await exited;
    };
    const start = async () => {
        app = await launchApp(dataDir);
        await button(await app.firstWindow(), 'New tournament').waitFor({ timeout: 10_000 });
    };

    await start();
    await inWindow('move');
    const moved = await inWindow('read');
    await expect.poll(stored).toEqual(moved);
    await crash();
    await start();
    await expect.poll(() => inWindow('read')).toEqual(moved);

    // Quitting right after a change is not too early to remember it.
    await inWindow('maximize');
    await expect.poll(async () => (await inWindow('read')).isMaximized).toBe(true);
    const exited = new Promise((resolve) => app!.process().once('exit', resolve));
    await app!.evaluate(({ app }) => app.quit());
    await exited;
    expect(stored()).toEqual({ ...moved, isMaximized: true });
    await start();
    await expect.poll(() => inWindow('read')).toEqual({ ...moved, isMaximized: true });
});

test('the sounds can be made quieter and muted, and stay so', async () => {
    let page = await launch();
    // The sounds are not in the page, so remember each one that plays.
    const listen = () =>
        page.evaluate(() => {
            const played: HTMLMediaElement[] = [];
            Object.assign(window, { played });
            const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                played.push(this);
                return play.call(this);
            };
        });
    const played = () =>
        page.evaluate(() =>
            (window as unknown as { played: HTMLMediaElement[] }).played.map(({ volume, muted }) => ({
                volume,
                muted,
            })),
        );
    await listen();
    await page.getByRole('link', { name: 'Settings' }).click();
    await button(page, 'Play a sound').click();
    await expect.poll(played).toEqual([{ volume: 1, muted: false }]);
    await page.getByRole('slider').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    await page.getByText('Volume (80%)').waitFor();
    await expect.poll(played).toEqual([{ volume: 0.8, muted: false }]); // at once
    // It never gets silent this way.
    await page.keyboard.press('Home');
    await page.getByText('Volume (5%)').waitFor();
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
    await page.getByText('Volume (50%)').waitFor();
    // Moved faster than it can be saved, it must not jump back to where it was.
    const seen = await page.evaluate(async () => {
        const slider = document.querySelector<HTMLInputElement>('input[type=range]')!;
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        const seen: string[] = [];
        for (let volume = 55; volume <= 95; volume += 5) {
            setValue.call(slider, String(volume));
            slider.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const end = performance.now() + 300;
        while (performance.now() < end) {
            await new Promise((resolve) => setTimeout(resolve));
            seen.push(slider.value);
        }
        return [...new Set(seen)];
    });
    expect(seen).toEqual(['95']);
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowLeft');
    await page.getByText('Volume (50%)').waitFor();

    await page.getByRole('link', { name: 'Control panel' }).click();
    await button(page, 'New tournament').click();
    await page.getByPlaceholder('e.g. Friday Night Poker').fill('Quiet Night');
    await button(page, 'Create tournament').click();
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();
    const mute = button(page, 'Mute sounds');
    expect(await mute.getAttribute('aria-pressed')).toBe('false');
    await mute.click();
    await expect.poll(() => mute.getAttribute('aria-pressed')).toBe('true');
    await expect.poll(played).toEqual([{ volume: 0.5, muted: true }]);
    await bustFirstSeatedPlayer(page);
    await expect.poll(played).toEqual([
        { volume: 0.5, muted: true },
        { volume: 0.5, muted: true },
    ]);

    // Still muted the next time, and as loud as before afterwards.
    await quitApp(app!);
    page = await launch();
    await listen();
    expect(await button(page, 'Mute sounds').getAttribute('aria-pressed')).toBe('true');
    await button(page, 'Mute sounds').click();
    await expect.poll(() => button(page, 'Mute sounds').getAttribute('aria-pressed')).toBe('false');
    await bustFirstSeatedPlayer(page);
    await expect.poll(played).toEqual([{ volume: 0.5, muted: false }]);
    expect(problems).toEqual([]);
});

test('menus, dialogs and errors follow the language, and a backup can be restored', async () => {
    const page = await launch();
    const menu = () => app!.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? []);
    if (process.platform !== 'darwin') expect(await menu()).toEqual(['File', 'Edit', 'Window']);
    await page.getByRole('link', { name: 'Settings' }).click();
    await button(page, 'Français').click();
    await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
    if (process.platform !== 'darwin') expect(await menu()).toEqual(['Fichier', 'Édition', 'Fenêtre']);

    const backup = path.join(dataDir, 'test.dmibak');
    const notABackup = path.join(dataDir, 'notes.txt');
    fs.writeFileSync(notABackup, 'hello');
    const importFile = async (file: string) => {
        await chooseFile(file);
        await button(page, 'Importer une sauvegarde…').click();
        await page.getByRole('dialog').getByRole('checkbox').check();
        await button(page, 'Importer et remplacer').click();
    };

    await importFile(notABackup);
    await page.getByText("Ce fichier n'est pas une sauvegarde Deal me in.", { exact: false }).waitFor();

    // A player with a photo, a backup, and then a photo folder that cannot be written to.
    await page.evaluate(() => {
        const photo = new TextEncoder().encode('RIFF....WEBP, but not really an image');
        return window.api.addPlayer({ name: 'With Photo', nickname: '', email: '', photo });
    });
    await chooseFile(backup);
    await button(page, 'Exporter toutes les données').click();
    await page.getByText('Sauvegarde enregistrée dans', { exact: false }).waitFor();
    const added = (await page.evaluate(() => window.api.getPlayers())).find((p) => p.name === 'With Photo')!;
    await page.evaluate((id) => window.api.deletePlayer(id), added.id);
    fs.rmSync(path.join(dataDir, 'photos'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'photos'), 'a file where the folder should be');

    // The data is there again, and the message about the photo waits for the operator.
    await Promise.all([page.waitForEvent('load'), importFile(backup)]);
    const shown = await app!.evaluate(() => (globalThis as { shownMessage?: { detail: string } }).shownMessage);
    expect(shown?.detail).toMatch(/^1 image\(s\) n'ont pas pu être restaurées : photos\//);
    expect((await page.evaluate(() => window.api.getPlayers())).map((p) => p.name)).toContain('With Photo');

    // What the main process explains reaches the screen.
    await page.getByRole('link', { name: 'Projecteur' }).click();
    const tooLarge = path.join(dataDir, 'large.png');
    fs.writeFileSync(tooLarge, '');
    fs.truncateSync(tooLarge, 51 * 1024 * 1024);
    await page.locator('input[type=file]').first().setInputFiles(tooLarge);
    await page.getByText('Le fichier choisi dépasse 50 Mo.').waitFor();
});

test('a photo is stored small and the right way up, and can be removed', async () => {
    const page = await launch();
    await page.getByRole('link', { name: 'Players' }).click();
    const files = () => fs.readdirSync(path.join(dataDir, 'photos')).map((name) => path.join(dataDir, 'photos', name));
    const pick = (name: string, buffer: Buffer) =>
        page.locator('input[type=file]').setInputFiles({ name, mimeType: '', buffer });
    // A picture with a red left half; the right half is blue, or transparent in a PNG.
    const draw = async (type: string, width: number, height: number) =>
        Buffer.from(
            await page.evaluate(
                async ({ type, width, height }) => {
                    const canvas = new OffscreenCanvas(width, height);
                    const context = canvas.getContext('2d')!;
                    context.fillStyle = 'red';
                    context.fillRect(0, 0, width / 2, height);
                    context.fillStyle = 'blue';
                    if (type === 'image/jpeg') context.fillRect(width / 2, 0, width / 2, height);
                    return [...new Uint8Array(await (await canvas.convertToBlob({ type })).arrayBuffer())];
                },
                { type, width, height },
            ),
        );
    // The size of a stored photo, and the colours near its top left and bottom right corner.
    const look = (file: string) =>
        page.evaluate(async (file) => {
            const image = new Image();
            image.src = `data:image/webp;base64,${file}`;
            await image.decode();
            const { naturalWidth: width, naturalHeight: height } = image;
            const context = new OffscreenCanvas(width, height).getContext('2d')!;
            context.drawImage(image, 0, 0);
            const colour = (x: number, y: number) =>
                [...context.getImageData(x, y, 1, 1).data].map((value) => Math.round(value / 255)).join('');
            return { width, height, first: colour(9, 9), last: colour(width - 9, height - 9) };
        }, fs.readFileSync(file).toString('base64'));

    // A phone held upright stores the picture lying, and that it has to be turned to the right.
    const jpeg = await draw('image/jpeg', 2000, 1000);
    const turned = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
    await page.getByLabel('Name', { exact: false }).first().fill('Upright');
    await pick('phone.jpg', Buffer.concat([jpeg.subarray(0, 2), turned, jpeg.subarray(2)]));
    await button(page, 'Discard this photo').waitFor();

    // What cannot be read is said at once, and the photo chosen before stays.
    await pick('IMG_0001.HEIC', Buffer.from('....ftypheic'));
    await page.getByText('This file cannot be used as a photo.', { exact: false }).waitFor();
    await button(page, 'Add player').click();
    await page.getByRole('link', { name: 'Upright' }).waitFor();
    const [stored] = files();
    expect(await look(stored)).toEqual({ width: 200, height: 400, first: '1001', last: '0011' });
    expect(fs.statSync(stored).size).toBeLessThan(50_000);

    // The tournament has its own copy of the player.
    await page.evaluate(async () => {
        const player = (await window.api.getPlayers()).find((p) => p.name === 'Upright')!;
        await window.api.createTournament({
            name: 'Photo Night',
            structureId: (await window.api.getStructures())[0].id,
            playerIds: [player.id],
            tableCount: 1,
            maxPlayersPerTable: 9,
            autoBalance: false,
            autoMerge: false,
            shuffleFinalTable: false,
            entryFee: 0,
            lastEntryLevel: null,
            rebuy: null,
            addOn: null,
            prizes: [],
        });
    });
    const photoInTournament = async () => (await state(page)).unassignedPlayers[0].photo_path;

    // Replaced: only the new one is left, with its transparent half.
    await page.getByRole('link', { name: 'Upright' }).click();
    await pick('logo.png', await draw('image/png', 100, 50));
    await button(page, 'Discard this photo').waitFor();
    await button(page, 'Save').click();
    await page.getByText('Saved', { exact: false }).waitFor();
    expect(files()).toHaveLength(1);
    expect(await look(files()[0])).toMatchObject({ width: 100, height: 50, first: '1001', last: '0000' });
    expect(await photoInTournament()).toBe(files()[0]);

    // Removed, but only when the form is saved.
    await button(page, 'Remove the photo').click();
    await button(page, 'Keep the photo').click();
    await button(page, 'Save').click();
    await page.getByText('Saved', { exact: false }).waitFor();
    expect(files()).toHaveLength(1);
    await button(page, 'Remove the photo').click();
    await page.getByText('The photo will be removed when you save.').waitFor();
    expect(files()).toHaveLength(1);
    await button(page, 'Save').click();
    await page.getByText('Saved', { exact: false }).waitFor();
    expect(files()).toEqual([]);
    expect(await photoInTournament()).toBeUndefined();
    await expect.poll(() => button(page, 'Remove the photo').count()).toBe(0);
});

test('a form shows errors in view, and Escape does not throw away what was entered', async () => {
    const page = await launch();
    await app!.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(900, 600));
    await button(page, 'New tournament').click();
    const name = page.getByPlaceholder('e.g. Friday Night Poker');
    await name.fill('Kept');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    expect(await name.inputValue()).toBe('Kept');

    // Creating fails while the form is scrolled to its end.
    const db = new Database(path.join(dataDir, 'poker_manager.db'));
    db.exec("CREATE TRIGGER broken BEFORE INSERT ON Tournaments BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await page.getByText('The Poker Brat').scrollIntoViewIfNeeded();
    await button(page, 'Create tournament').click();
    const error = page.getByText('The tournament could not be created.', { exact: false });
    await error.waitFor();
    const isInView = await error.evaluate((e) => {
        const box = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(box.x + 5, box.y + box.height / 2));
    });
    expect(isInView).toBe(true);
    db.exec('DROP TRIGGER broken');
    db.close();
    await button(page, 'Create tournament').click();

    // The order of the players still in is kept as well, and the clock waits.
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();
    await button(page, 'Play').click();
    await button(page, 'Terminate').click();
    const finalize = page.getByRole('dialog', { name: 'Finalize standings' });
    await finalize
        .getByRole('button', { name: /^Move down:/ })
        .first()
        .click();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await finalize.isVisible()).toBe(true);
    expect((await state(page)).isPaused).toBe(true);
    await button(page, 'Cancel').click();
    await expect.poll(async () => (await state(page)).isPaused).toBe(false);
});

test('a page gets no permission, cannot show other pages, and still plays sounds', async () => {
    const page = await launch();
    const states = await page.evaluate(async () => {
        await Notification.requestPermission();
        const names: PermissionName[] = ['notifications', 'geolocation', 'camera', 'microphone', 'midi'];
        return Promise.all(names.map(async (name) => (await navigator.permissions.query({ name })).state));
    });
    expect(new Set(states)).toEqual(new Set(['denied']));
    // Asks without looking at the state first.
    const location = page.evaluate(
        () => new Promise((resolve) => navigator.geolocation.getCurrentPosition(resolve, (e) => resolve(e.code))),
    );
    expect(await location).toBe(1); // PERMISSION_DENIED

    await page.evaluate(() => {
        const { play } = HTMLMediaElement.prototype;
        HTMLMediaElement.prototype.play = function () {
            const playing = play.call(this);
            Object.assign(window, { playing });
            return playing;
        };
    });
    await app!.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.send('onSoundCue', 'eliminate'),
    );
    await page.waitForFunction(() => 'playing' in window);
    await page.evaluate(() => (window as unknown as { playing: Promise<void> }).playing); // rejects if it cannot play
    expect(problems).toEqual([]);

    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.src = window.location.pathname;
        document.body.append(frame);
    });
    await expect.poll(() => problems.join()).toContain("frame-src 'none'");
});

// Only packaging changes the fuses.
test.runIf(!!process.env.SMOKE_APP)('the packaged app cannot be used as Node', async () => {
    await launch(); // a second copy of the app with the same data quits by itself
    const { status, stdout } = spawnSync(
        process.env.SMOKE_APP!,
        ['-e', 'console.log("I am Node")', 'app', ...systemArgs()],
        {
            env: { ...process.env, DEAL_ME_IN_DATA_DIR: dataDir, ELECTRON_RUN_AS_NODE: '1' },
            encoding: 'utf8',
            timeout: 30_000,
        },
    );
    expect(status).toBe(0);
    expect(stdout).not.toContain('I am Node');
});

test('a structure that cannot be read does not block the editor window', async () => {
    const page = await launch();
    const db = new Database(path.join(dataDir, 'poker_manager.db'));
    db.exec("UPDATE Structures SET data = '{oops' WHERE name = 'Standard Turbo'");
    db.close();
    await page.getByRole('link', { name: 'Structures' }).click();
    const edit = buttonsFor(page, 'Edit');
    const [editor] = await Promise.all([app!.waitForEvent('window'), edit.first().click()]);
    await resize('structure-editor');
    editor.setDefaultTimeout(10_000);
    await editor.getByText('This could not be loaded.').waitFor();
    await edit.nth(1).click();
    await expect.poll(() => editor.getByPlaceholder('e.g. Weekly Turbo').inputValue()).toBe('Deep Stack');
});

test('the projector follows the app until it gets a design of its own, which can be reset', async () => {
    const page = await launch();
    const [projector] = await Promise.all([
        app!.waitForEvent('window'),
        page.evaluate(() => window.api.openProjector()),
    ]);
    const expectBackground = (color: string) =>
        expect
            .poll(() =>
                projector.evaluate(() => {
                    const screen = document.querySelector('#root .font-semibold');
                    return screen && getComputedStyle(screen).backgroundColor;
                }),
            )
            .toBe(color);
    const accent = async (name: string) => {
        await page.getByRole('link', { name: 'Settings' }).click();
        await button(page, name).click();
    };
    await expectBackground('rgb(35, 46, 58)');
    await accent('Plum');
    await expectBackground('rgb(53, 39, 56)');

    // Something else is chosen: the colours still follow.
    await page.getByRole('link', { name: 'Projector' }).click();
    const resetAll = button(page, 'Reset everything');
    expect(await resetAll.isDisabled()).toBe(true);
    await page.getByRole('switch', { name: 'Text shadow' }).click();
    await accent('Pine');
    await expectBackground('rgb(29, 49, 44)');

    // The background is chosen, and stays until it is reset. A dark text comes with a light one.
    await page.getByRole('link', { name: 'Projector' }).click();
    await page.getByLabel('Background color').fill('#f0f0f0');
    await expectBackground('rgb(240, 240, 240)');
    expect(await page.getByLabel('Text color').inputValue()).toBe('#1a1a1a');
    await accent('Terracotta');
    await expectBackground('rgb(240, 240, 240)');
    await page.getByRole('link', { name: 'Projector' }).click();
    await button(page, 'Reset: Background').click();
    await expectBackground('rgb(67, 44, 34)');
    await expectFocusIsKept(page);
    await button(page, 'Reset: Text shadow').waitFor(); // which is still on

    // Everything at once, with the image that was chosen.
    await page
        .locator('input[type=file]')
        .first()
        .setInputFiles(path.join(root, 'public', 'default_avatar.jpg'));
    await button(page, 'Reset: Logo').waitFor();
    const images = () => fs.readdirSync(path.join(dataDir, 'projector'));
    expect(images()).toHaveLength(1);
    await resetAll.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reset everything' }).click();
    await expect.poll(() => resetAll.isDisabled()).toBe(true);
    expect(await buttonsFor(page, 'Reset').count()).toBe(0);
    await expect.poll(images).toEqual([]);
    await expectFocusIsKept(page);
    expect(problems).toEqual([]);
});

// The texts on the projector that do not fit where they are.
const findCutOff = (projector: Page) =>
    projector.evaluate(() => {
        const texts = document.createTreeWalker(document.querySelector('#root')!, NodeFilter.SHOW_TEXT);
        const isCutOff = (text: Node) => {
            const element = text.parentElement!;
            if (element.closest('.sr-only')) return false; // the same text is visible next to it
            const range = document.createRange();
            range.selectNodeContents(text);
            const box = range.getBoundingClientRect();
            const column = element.closest('section, aside')?.getBoundingClientRect();
            if (!column) return false; // the hint about the keys
            // The box of a text is higher than its letters.
            const spare = 0.15 * parseFloat(getComputedStyle(element).fontSize);
            return (
                box.right > column.right + 1 ||
                box.left < column.left - 1 ||
                box.top < column.top - spare ||
                box.bottom > column.bottom + spare
            );
        };
        const cutOff = [];
        while (texts.nextNode()) if (isCutOff(texts.currentNode)) cutOff.push(texts.currentNode.textContent);
        return cutOff;
    });

test('long amounts fit on the projector', async () => {
    const page = await launch();
    const create = async (firstPrize: number) => {
        await page.evaluate(async (firstPrize) => {
            await window.api.setSetting('currency', 'CHF');
            await window.api.setSetting('language', 'fr');
            const level = { smallBlind: 150000, bigBlind: 300000, ante: 300000, duration: 200 };
            const structureId = await window.api.saveStructure({
                name: 'Long amounts',
                starting_chips: 1000000,
                data: JSON.stringify([level, level]),
            });
            await window.api.createTournament({
                name: 'The Long Amounts Championship of the Neighbourhood, 2026',
                structureId,
                playerIds: (await window.api.getPlayers()).map((p) => p.id),
                tableCount: 2,
                maxPlayersPerTable: 9,
                autoBalance: true,
                autoMerge: true,
                shuffleFinalTable: true,
                entryFee: 0,
                lastEntryLevel: null,
                rebuy: null,
                addOn: null,
                prizes: Array.from({ length: 12 }, (_, i) => ({ place: i + 1, amount: firstPrize / (i + 1) })),
            });
        }, firstPrize);
    };
    await page.evaluate(() => window.api.openProjector());
    const projector =
        app!.windows().find((w) => w.url().includes('#/projector')) ?? (await app!.waitForEvent('window'));
    await resize('#/projector');
    // The width limits how large the first prizes can be, the height the second.
    for (const firstPrize of [1234567.5, 90]) {
        await create(firstPrize);
        // The first time, the window may still be loading.
        await expect.poll(() => projector.getByText(/CHF$/).count()).toBe(12);
        for (const [width, height] of [
            [1280, 720],
            [1024, 768],
            [1080, 1920],
            [1920, 600],
        ]) {
            await app!.evaluate(
                ({ BrowserWindow }, [w, h]) =>
                    BrowserWindow.getAllWindows()
                        .find((x) => x.webContents.getURL().includes('#/projector'))
                        ?.setContentSize(w, h),
                [width, height],
            );
            await projector.waitForTimeout(200);
            expect(await projector.getByText(/CHF$/).count()).toBe(12);
            // The blinds now and next, and the time left of 200 minutes.
            expect(await projector.getByText(/^150\s000 \/ 300\s000$/).count()).toBe(2);
            expect(await projector.locator('body').innerText()).toContain('200:00');
            expect(await findCutOff(projector), `${width}x${height}`).toEqual([]);
        }
    }
});

test('the projector shows the seats instead of the clock', async () => {
    const page = await launch();
    await page.evaluate(async () => {
        await window.api.createTournament({
            name: 'Seats Night',
            structureId: (await window.api.getStructures())[0].id,
            playerIds: (await window.api.getPlayers()).map((p) => p.id),
            tableCount: 2,
            maxPlayersPerTable: 5,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            entryFee: 0,
            lastEntryLevel: null,
            rebuy: null,
            addOn: null,
            prizes: [],
        });
    });
    const [projector] = await Promise.all([app!.waitForEvent('window'), button(page, 'Open projector').click()]);
    await resize('#/projector');
    projector.setDefaultTimeout(10_000);
    await projector.getByText('Average stack').waitFor();
    await button(page, 'Seats').click();
    await projector.getByText('The seats have not been drawn yet.').waitFor();
    expect(await projector.getByText('Average stack').count()).toBe(0);
    await button(page, 'Randomize').click();
    await button(page, 'OK').click();

    // Everyone, at their seat, on every shape of screen.
    const { tables } = await state(page);
    const expected = tables.flatMap((t) => t.seats.map((s) => `${s.seatNumber} ${s.player!.name}`));
    for (const [width, height] of [
        [1280, 720],
        [1024, 768],
        [1080, 1920],
        [1920, 600],
    ]) {
        await app!.evaluate(
            ({ BrowserWindow }, [w, h]) =>
                BrowserWindow.getAllWindows()
                    .find((x) => x.webContents.getURL().includes('#/projector'))
                    ?.setContentSize(w, h),
            [width, height],
        );
        await projector.waitForTimeout(200);
        const shown = (await projector.getByRole('listitem').allInnerTexts()).map((text) => text.replace(/\s+/g, ' '));
        expect(shown).toEqual(expected);
        expect(await findCutOff(projector), `${width}x${height}`).toEqual([]);
    }
    expect(await projector.locator('body').innerText()).toContain('15:00');

    // Someone who is out leaves, and someone without a seat is named.
    const [first] = tables[0].seats.map((s) => s.player!);
    await page.evaluate((id) => window.api.bustPlayer(id), first.id);
    await expect.poll(() => projector.getByRole('listitem').count()).toBe(9);
    await page.evaluate((id) => window.api.unbustPlayer(id), first.id);
    await projector.getByText(`Waiting for a seat: ${first.name}`).waitFor();

    // It starts with the clock again the next time.
    await button(page, 'Clock').click();
    await projector.getByText('Average stack').waitFor();
    await button(page, 'Seats').click();
    await button(page, 'Close projector').click();
    await button(page, 'Open projector').waitFor();
    await expectFocusIsKept(page);
    const [again] = await Promise.all([app!.waitForEvent('window'), button(page, 'Open projector').click()]);
    await again.getByText('Average stack').waitFor();
    expect(problems).toEqual([]);
});

test('the structure editor never loses or overwrites work', async () => {
    const page = await launch();
    const names = () => page.evaluate(async () => (await window.api.getStructures()).map((s) => s.name));
    await page.getByRole('link', { name: 'Structures' }).click();

    const [editor] = await Promise.all([app!.waitForEvent('window'), buttonsFor(page, 'Edit').first().click()]);
    const name = editor.getByPlaceholder('e.g. Weekly Turbo');
    const question = editor.getByRole('dialog');
    await expect.poll(() => name.inputValue()).toBe('Standard Turbo');
    await resize('structure-editor');
    editor.setDefaultTimeout(10_000);

    // Asking for a new structure with unsaved changes: keep them, then discard them.
    await name.fill('Changed');
    await button(page, 'Create new structure').click();
    await question.getByRole('button', { name: 'Cancel' }).click();
    expect(await name.inputValue()).toBe('Changed');
    await button(page, 'Create new structure').click();
    await question.getByRole('button', { name: 'Discard changes' }).click();
    await expect.poll(() => name.inputValue()).toBe('');

    // The new structure is added; it used to replace the one that was open before.
    await name.fill('Brand New');
    await button(editor, 'Add level').click();
    await button(editor, 'Add break').click();
    // A cleared field is not a 0, and must be filled in before saving.
    const duration = editor.getByLabel('Break: Duration');
    await duration.fill('');
    await button(editor, 'Save').click();
    await editor.getByText('Every break must last at least 1 minute', { exact: false }).waitFor();
    await duration.pressSequentially('5');
    expect(await duration.inputValue()).toBe('5');
    // The break goes first, without a mouse.
    await editor.getByRole('button', { name: 'Move up: Break' }).press('Enter');
    await button(editor, 'Save').click();
    await editor.getByText('Structure saved successfully!').waitFor();
    expect(await names()).toEqual(['Standard Turbo', 'Deep Stack', 'Brand New']);
    const saved = await page.evaluate(async () => (await window.api.getStructures())[2].data);
    expect(JSON.parse(saved)).toMatchObject([
        { isBreak: true, duration: 5 },
        { smallBlind: 25, bigBlind: 50 },
    ]);

    // Deleted meanwhile: saving says so, and saving again keeps it.
    await page.evaluate(async () => window.api.deleteStructure((await window.api.getStructures())[2].id));
    await name.fill('Brand New 2');
    await button(editor, 'Save').click();
    await editor.getByText('was deleted in the meantime', { exact: false }).waitFor();
    await button(editor, 'Save').click();
    await editor.getByText('Structure saved successfully!').waitFor();
    expect(await names()).toEqual(['Standard Turbo', 'Deep Stack', 'Brand New 2']);

    // Closing the window with unsaved changes asks first.
    const closeWindow = () =>
        app!.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows()
                .find((w) => w.webContents.getURL().includes('structure-editor'))
                ?.close(),
        );
    await name.fill('Half done');
    await closeWindow();
    await question.getByRole('button', { name: 'Cancel' }).click();
    expect(await name.inputValue()).toBe('Half done');
    // So does quitting, and the control panel stays until that is settled.
    await app!.evaluate(({ app }) => app.quit());
    await question.getByRole('button', { name: 'Cancel' }).click();
    expect((await state(page)).isActive).toBe(false); // the control panel still answers
    await closeWindow();
    // The window can be gone before the click is reported as done.
    const closed = editor.waitForEvent('close');
    await question
        .getByRole('button', { name: 'Discard changes' })
        .click()
        .catch(() => {});
    await closed;
    expect(await names()).toEqual(['Standard Turbo', 'Deep Stack', 'Brand New 2']);
    expect(problems).toEqual([]);
});

test('a damaged database is replaced by a copy, and kept', async () => {
    let page = await launch();
    await page.evaluate(() => window.api.addPlayer({ name: 'Still Here', nickname: '', email: '' }));
    await page.evaluate(async () =>
        window.api.createTournament({
            name: 'Friday Night',
            structureId: 1,
            playerIds: (await window.api.getPlayers()).map((p) => p.id),
            tableCount: 2,
            maxPlayersPerTable: 9,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            entryFee: 0,
            lastEntryLevel: null,
            rebuy: null,
            addOn: null,
            prizes: [],
        }),
    );
    await quitApp(app!);
    const file = path.join(dataDir, 'poker_manager.db');
    const copy = path.join(dataDir, 'backups', 'before-update-from-v1-2026-05-01T18-30-00-000Z.db');
    fs.mkdirSync(path.dirname(copy));
    const db = new Database(file);
    db.prepare('VACUUM INTO ?').run(copy);
    db.close();
    const damaged = 'x'.repeat(50_000);
    fs.writeFileSync(file, damaged);

    // The question comes before the first window.
    const start = async () => {
        app = await launchApp(dataDir, {
            prepare: `globalThis.shown = [];
            electron.dialog.showMessageBox = (options) =>
                new Promise((resolve) => shown.push({ ...options, answer: (response) => resolve({ response }) }));`,
        });
    };
    interface Shown extends Electron.MessageBoxOptions {
        answer: (button: number) => void;
    }
    const shown = (i: number) =>
        app!.evaluate((_, i) => {
            const box = (globalThis as unknown as { shown: Shown[] }).shown[i];
            return box && { detail: box.detail, buttons: box.buttons };
        }, i);
    const answer = (i: number, button: number) =>
        app!.evaluate(
            (_, [i, button]) => (globalThis as unknown as { shown: Shown[] }).shown[i].answer(button),
            [i, button],
        );

    // Until it is answered, starting the app again must not open a window without data.
    await start();
    await expect.poll(async () => (await shown(0))?.buttons).toHaveLength(4);
    await app!.evaluate(({ app }) => app.emit('second-instance'));
    expect(await app!.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(0);
    const exited = new Promise((resolve) => app!.process().once('exit', resolve));
    await answer(0, 3).catch(() => {}); // Quit: the app can be gone before it replies
    await exited;
    expect(fs.readFileSync(file, 'utf-8')).toBe(damaged);

    await start();
    await expect.poll(() => shown(0)).toBeTruthy();
    await answer(0, 0);
    await expect.poll(() => shown(1)).toBeTruthy();
    const kept = fs.readdirSync(dataDir).find((name) => name.includes('-damaged-'))!;
    expect((await shown(1)).detail).toContain(kept);
    expect(fs.readFileSync(path.join(dataDir, kept), 'utf-8')).toBe(damaged);
    await answer(1, 0);
    page = await app!.firstWindow();
    await page.getByText('Friday Night').first().waitFor();
    expect((await page.evaluate(() => window.api.getPlayers())).map((p) => p.name)).toContain('Still Here');
    expect(await state(page)).toMatchObject({ name: 'Friday Night', isPaused: true, playersRemaining: 11 });

    // This time only a page in an old tournament is damaged. Everything else can be kept.
    await quitApp(app!);
    const night = new Database(file);
    night
        .prepare("INSERT INTO Tournaments (name, status, state) VALUES ('Long Ago', 'archived', ?)")
        .run(JSON.stringify({ filler: 'x'.repeat(200_000) }));
    night.pragma('wal_checkpoint(TRUNCATE)');
    night.close();
    const bytes = fs.readFileSync(file);
    const middle = Math.floor((bytes.indexOf('x'.repeat(1000)) + bytes.lastIndexOf('x'.repeat(1000))) / 2);
    bytes.fill(0xff, middle - (middle % 4096), middle - (middle % 4096) + 4096);
    fs.writeFileSync(file, bytes);
    await start();
    await expect.poll(async () => (await shown(0))?.buttons?.[0]).toBe('Keep what can be read');
    await answer(0, 0);
    await expect.poll(() => shown(1)).toBeTruthy();
    await answer(1, 0);
    page = await app!.firstWindow();
    await page.getByText('Friday Night').first().waitFor();
    expect(await state(page)).toMatchObject({ name: 'Friday Night', isPaused: true, playersRemaining: 11 });
    expect((await page.evaluate(() => window.api.getArchivedTournaments())).map((t) => t.name)).toEqual(['Long Ago']);
});

// The network between the phone and the app, which can stop working without a word, as when a
// phone leaves the room.
async function startNetwork(appPort: number) {
    const sockets = new Set<net.Socket>();
    let isDead = false;
    const server = net.createServer((phone) => {
        const app = net.connect(appPort, '127.0.0.1');
        for (const [from, to] of [
            [phone, app],
            [app, phone],
        ]) {
            sockets.add(from);
            from.on('data', (data) => !isDead && to.write(data));
            from.on('close', () => to.destroy());
            from.on('error', () => {});
        }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return {
        port: (server.address() as net.AddressInfo).port,
        die: () => (isDead = true),
        recover: () => {
            isDead = false;
            for (const socket of sockets) socket.destroy();
        },
        close: () => {
            server.close();
            for (const socket of sockets) socket.destroy();
        },
    };
}

test('a phone controls the tournament, and comes back after losing the connection', async () => {
    const page = await launch();
    await page.evaluate(async () => {
        await window.api.createTournament({
            name: 'Phone Night',
            structureId: (await window.api.getStructures())[0].id,
            playerIds: (await window.api.getPlayers()).map((p) => p.id),
            tableCount: 2,
            maxPlayersPerTable: 5,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            entryFee: 0,
            lastEntryLevel: null,
            rebuy: { price: 20, chips: 5000, lastLevel: null },
            addOn: null,
            prizes: [],
        });
        await window.api.randomizeSeating();
    });
    await button(page, 'OK').click(); // the draw
    await button(page, 'Control it from a phone').click();
    await page.getByRole('img', { name: 'QR code for' }).waitFor();
    const remote = () => page.evaluate(() => window.api.getPhoneRemote());
    const { port, code } = await remote();
    const network = await startNetwork(port!);
    try {
        // A window of its own, because there is no other browser on every system. It has nothing of
        // the app: no preload, and a page that came over the network.
        const [phone] = await Promise.all([
            app!.waitForEvent('window'),
            app!.evaluate(({ BrowserWindow }, url) => {
                const window = new BrowserWindow({ webPreferences: { partition: 'phone' } });
                window.setContentSize(390, 750);
                void window.loadURL(url);
            }, `http://127.0.0.1:${network.port}/#${code}`),
        ]);
        phone.setDefaultTimeout(15_000);
        await page.getByRole('status').getByText('Connected', { exact: true }).waitFor();
        expect((await remote()).code).not.toBe(code); // the next phone needs another one
        await button(page, 'Close').click();
        await button(page, 'Control it from a phone (1 connected)').waitFor();
        expect((await remote()).code).toBeNull();
        await button(phone, 'Play').click();
        await button(page, 'Pause').waitFor();
        await button(phone, 'Next level').click();
        await expect.poll(async () => (await state(page)).currentLevelIndex).toBe(1);
        await button(page, 'Pause').click();
        await button(phone, 'Play').waitFor();
        expect((await remote()).phones).toMatchObject([{ isConnected: true }]);
        expect(phone.url()).not.toContain('#'); // the code does not stay in the address

        // Two taps bust a player.
        await button(phone, 'Players').click();
        const { tables } = await state(page);
        const victim = tables[0].seats[0].player!;
        await phone.locator('li').getByRole('button', { name: victim.name }).click();
        await phone.getByRole('dialog').getByRole('button', { name: 'Bust' }).click();
        await expect.poll(async () => (await state(page)).bustedPlayers.map((p) => p.id)).toEqual([victim.id]);
        await phone.getByRole('dialog').waitFor({ state: 'detached' });
        // They come back with a rebuy, and Randomize gives them a seat.
        await phone.locator('li').getByRole('button', { name: victim.name }).click();
        await phone.getByRole('dialog').getByRole('button', { name: 'Rebuy' }).click();
        await button(phone, 'Randomize').click();
        // Announced with the phone, so nobody has to do it again at the computer.
        await page.getByRole('dialog', { name: 'Seat changes' }).waitFor();
        await phone.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
        await page.getByRole('dialog').waitFor({ state: 'detached' });
        expect(await state(page)).toMatchObject({ playersRemaining: 10, unassignedPlayers: [], bustedPlayers: [] });
        await button(phone, 'Undo: Randomize').click();
        await phone.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
        await expect.poll(async () => (await state(page)).unassignedPlayers).toHaveLength(1);
        await phone.getByRole('dialog').waitFor({ state: 'detached' });
        await button(phone, 'Clock').click();

        // It must never go on showing a time that may be wrong.
        network.die();
        await phone.getByText('No connection to the computer').waitFor();
        expect(await button(phone, 'Play').count()).toBe(0);
        await page.evaluate(() => window.api.nextLevel(1));
        network.recover();
        await phone.getByText(/^Level 3,/).waitFor();

        // The page can be opened again, but not once the operator has disconnected the phone.
        await phone.reload();
        await phone.getByText(/^Level 3,/).waitFor();
        const { phones } = await remote();
        expect(phones).toHaveLength(1);
        await button(page, 'Control it from a phone (1 connected)').click();
        await button(page, 'Disconnect: ' + phones[0].name).click();
        await phone.getByText('Scan the code on the computer').waitFor();
        // A new code for a phone that was in: it is still the same phone.
        const open = async () => {
            const { code } = await remote();
            await phone.goto('about:blank');
            await phone.goto(`http://127.0.0.1:${network.port}/#${code}`);
            await phone.getByText(/^Level 3,/).waitFor();
        };
        await open();
        await expect.poll(async () => (await remote()).phones).toMatchObject([{ isConnected: true }]);
        await open();
        expect((await remote()).phones).toHaveLength(1);

        // Nobody saves places that have changed with a phone since they were confirmed.
        await button(page, 'Close').click();
        await button(page, 'Terminate').click();
        const standings = page.getByRole('dialog', { name: 'Finalize standings' });
        const save = standings.getByRole('button', { name: 'Save results' });
        await expect.poll(() => save.isEnabled()).toBe(true);
        await phone.getByRole('button', { name: /^Players/ }).click(); // one still waits for a seat
        // Out of the full table, so nobody has to move.
        const full = (await state(page)).tables.find((table) => table.seats.every((seat) => seat.player))!;
        const { name } = full.seats[0].player!;
        await phone.locator('li').getByRole('button', { name }).click();
        await phone.getByRole('dialog').getByRole('button', { name: 'Bust' }).click();
        await expect.poll(async () => (await state(page)).bustedPlayers.map((p) => p.name)).toEqual([name]);
        await save.click();
        await standings.getByText('The tournament has changed').waitFor();
        await standings.getByRole('row', { name }).getByText('10th').waitFor(); // now it says so
        await save.click();
        await standings.waitFor({ state: 'detached' });
        await phone.getByText('No tournament is open.').waitFor();

        await button(page, 'Control it from a phone (1 connected)').click();
        await buttonsFor(page, 'Disconnect').click();

        // Nothing listens anymore once the dialog is closed, or gone with the page.
        await button(page, 'Close').click();
        await expect.poll(async () => (await remote()).port).toBeNull();
        await button(page, 'Control it from a phone').click();
        await expect.poll(async () => (await remote()).code).not.toBeNull();
        await page.reload();
        await button(page, 'Control it from a phone').waitFor();
        expect(await remote()).toMatchObject({ port: null, code: null });
    } finally {
        network.close();
    }
    // Losing the connection and refusing to save are errors in the console, and nothing else is.
    expect(problems.filter((problem) => !/WebSocket|ERR_|has changed in the meantime/.test(problem))).toEqual([]);
});

// Folders like this one are written differently in Node and Chromium addresses. The
// packaged app cannot simply be started from another folder on every system.
test.skipIf(!!process.env.SMOKE_APP)('the app works from a folder with an awkward name', async () => {
    const folder = path.join(dataDir, 'Poker [2026] 100% ~1 é');
    for (const part of ['dist', 'dist-electron', 'package.json']) {
        fs.cpSync(path.join(root, part), path.join(folder, part), { recursive: true });
    }
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(folder, 'node_modules'), 'junction');
    const page = await launch(folder);
    expect(await page.evaluate(async () => (await window.api.getPlayers()).length)).toBe(10);
    await page.getByRole('link', { name: 'Players' }).click();
    await page.getByText('Daniel Negreanu').waitFor();
    expect(problems).toEqual([]);
});
