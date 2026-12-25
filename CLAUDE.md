# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — Vite dev server + Electron with HMR (the only command for local development).
- `npm run format` — Prettier over the repo (4 spaces, single quotes, semicolons, 120 columns; Markdown is left alone). `npm run check` fails on unformatted files.
- `npm run check` — everything CI's `checks` job runs: formatting, lint, type-check, unit tests, `vite build`. Run it before every commit.
- `npm run test:smoke` — launches the built app (`npx vite build` first) and plays a short tournament through the UI, including a forced kill and restart (`tests/smoke/app.smoke.ts`, Playwright + Vitest). Run it after touching `main.ts`, `preload.ts`, IPC, packaging or dependencies: a missing native module passes every other check. `SMOKE_APP=<executable>` tests a packaged build instead, which CI does on Linux, Windows and macOS.
- `npm run build` — type-check → `vite build` → `electron-builder` packaging (DMG/NSIS/AppImage configured in `electron-builder.json5`).
- `npm run lint` — ESLint over the repo with zero warnings allowed (`eslint.config.js`). The TypeScript rules use type information, so a promise nobody waits for is an error: handle it, or write `void` if the function deals with its own errors.
- `npm run test` — Vitest unit tests (`tests/`, configured by `vitest.config.ts` — deliberately standalone so the electron Vite plugins don't load). Covers the tournament engine (`tests/tournament.test.ts`, plus `tests/tournament.random.test.ts`, which plays random operation sequences and checks the rules that must always hold; a failure prints the seed and the shortest failing sequence, and `RANDOM_PLAYS=5000` runs more of them) and the backup path/JSON layer (`tests/backup.test.ts`), both with `electron` and `electron/db` mocked, the rules of the forms (`tests/forms.test.ts`), and the database layer (`tests/db.test.ts`) against real SQLite in a temporary folder. Everything runs under plain Node.

## Architecture

This is an Electron app with two processes compiled by Vite, plus the types they share (`shared/types.ts`). Each folder has its own `tsconfig.json`: `electron/` has no browser globals, `src/` no Node, `shared/` neither. ESLint forbids imports between `electron/` and `src/`:

- **Main process** (`electron/`) owns all stateful logic: SQLite access, tournament state, and window creation.
- **Renderer process** (`src/`) is a React 18 + React Router (HashRouter) SPA — `HashRouter` is required because production loads via `file://`.

The processes communicate only through `window.api`. `shared/ipc.ts` is the contract: every request with its arguments and result, and every event with its payload. The preload builds `window.api` from it, and `electron/ipc/` has one handler per request, grouped by topic. A missing, misspelled or wrongly typed one does not compile. Handlers answer only the app's own page. The packaged `index.html` also gets a CSP meta tag injected at build time (see `injectCsp` in `vite.config.ts`); dev runs without it because HMR needs inline scripts.

### The tournament engine (`electron/tournament/`)

The tournament is one plain object, `Tournament` (`state.ts`). The rules change it in place and know nothing of Electron, the database or windows:

- `clock.ts`: real time into tournament time, levels, sleep.
- `seating.ts`: draws, merging, balancing, the final table. Every function returns the `SeatMove[]` to announce.
- `standings.ts`: eliminations, places and prizes.
- `snapshot.ts`: to and from the `state` JSON column, tolerating rows of any earlier version.

`manager.ts` is the only part with side effects. `tournamentManager` (one instance, `index.ts`) applies one action with those rules, then saves once and announces once. Put new rules in the modules and test them there; keep the manager thin.

The renderer is a thin view: it calls `window.api` and renders what `useTournamentState()` returns. **Do not copy tournament state into other state in the renderer.** `null` means that it has not arrived yet, not that nothing is running (`isActive` is false). Windows that show it are registered with `tournamentManager.addWindow(win)` (`electron/windows.ts`); the structure editor is not. `addWindow()` sends the state right away, but a new page is not listening yet, so the hook also fetches it.

### Tournament persistence and resume

Tournaments are rows in the `Tournaments` table with `status = 'running' | 'archived'`. **Several tournaments can be `running` at once**, but only one is live in the singleton; `getRunningTournaments()` lists them and `switchTournament(id)` saves the current one and rehydrates another. On app startup `main.ts` calls `tournamentManager.load()`, which reads the running tournament last in use (`activeTournamentId` in `Settings`, or else the newest) and rehydrates the singleton (always paused on resume/switch).

Two ways a tournament ends, both of which archive it:
- `reset()` (`stopTournament`) archives the current tournament and clears the singleton — the "archive without results" path.
- `finalize(survivorIds, eliminatedIds)` (`finalizeTournament`) writes per-player results and archives in one transaction, then clears. See the results model below.

### Per-player results, standings, and finalize

When a tournament is finalized, one row per player is written to `TournamentResults` (place, `playtime_sec`, `prize`, `entry_fee`). This is the **canonical reporting source** for the History and Player-profile pages — query it, don't re-derive from the `state` JSON.

How the engine knows each player's place and playtime:
- **Elimination order + time** — `bustPlayer()` adds the player to `bustedPlayers[]` and records their `bustElapsed` (their playtime) and `bustNumber` (increases with every elimination), both keyed by player id. `bustedPlayers[]` is ordered by that number: first out = last place. `unbustPlayer()` keeps both records until the player is **seated again**. Busting them before that corrects a mistaken un-bust, so they get their own place and playtime back; after that, their next elimination is a new one.
- **Survivors** — players still seated (or unassigned) at finalize time take the top places. The engine can't know their relative order, so `getStandings()` returns them ordered by seating and the operator reorders them in `FinalizeStandingsModal`, which can also correct the order of the eliminated players. `rankPlayers()` applies both orders and is the only place that assigns places and prizes. Survivors' playtime is the full `elapsedTime`.
- **Earnings are never stored** — `earnings = prize − entry_fee` is computed on read: per row in the renderer, totals per currency in `getPlayerProfile()`.

`entryFee`, `bustElapsed` and `bustNumber` are part of the persisted `state` JSON (`toSnapshot()` / `readSnapshot()`), so a finalize works correctly even after an app restart.

### Auto-balance / auto-merge / final table

`tidyTables()` (`seating.ts`) runs after every bust, and when the last waiting player has been seated, but not after the first draw. In order: final table (`shuffleFinalTable`, and everyone fits on one table) → merge (`autoMerge`, and everyone fits without the last table) → balance (`autoBalance`, and two tables differ by 2 or more; who moves is drawn from the fullest table). If anyone moves, the clock pauses and `SeatMovePopup` shows who.

**People waiting for a seat count as playing**, so a merge never takes away a seat they need. `unbustPlayer()` opens a table if the room is full, or the tournament would be blocked: the Play button is disabled while anyone waits. That table closes again by itself when it is not needed after all. Use `shuffle()` for every draw; `sort(() => Math.random() - 0.5)` is not fair.

### Database

`electron/db/` has one file per topic; import it as `./db`. `connection.ts` opens `better-sqlite3` at `app.getPath('userData')/poker_manager.db` (`main.ts` points `userData` at a separate `deal-me-in-dev` folder when the app is not packaged, or at `DEAL_ME_IN_DATA_DIR` if set, and allows only one running copy per folder) in WAL mode (with `foreign_keys = ON`) and creates: `Players`, `Structures`, `Tournaments`, `TournamentResults`, `Settings`. On first run `seed.ts` adds 10 default players and 2 default structures. Queries are typed with `prepare<Params, Row>()`; the row types that reach the renderer are in `shared/types.ts`. **`better-sqlite3` is a native module and is marked `external` in `vite.config.ts`** — do not try to bundle it.

**Schema changes are numbered migrations** (`electron/db/migrations.ts`). `user_version` counts the ones that have run. An existing database is copied to `backups/before-update-from-v<n>-*.db` first, then all missing migrations run in one transaction. Never edit a released migration; add one. A database from a newer version of the app is refused. **A new column or table must also be added to the backup code, or its data is silently lost in every export: follow `/change-db-schema`.** (The `state` JSON column is *not* migrated this way — see `/edit-tournament-state`.)

- **`Tournaments`** snapshots `entry_fee`, `currency`, and `structure_name` at creation so historical money/labels stay correct if settings or structures change later.
- **`TournamentResults`** is the per-player result table (FK to `Tournaments` cascades on delete; FK to `Players` does **not**). See "Per-player results" above.
- **Deleting a player** is refused while they are in a running tournament (`getRunningTournamentsWithPlayer()`): dropping them would move everyone below up a place, prizes included.
- **Soft delete:** `deletePlayer()` does *not* remove the row — it sets `is_deleted = 1`, blanks `name` (to `''`, satisfying the legacy `NOT NULL`) and nulls the other PII, deletes the photo file from disk, and scrubs the player's fields out of every tournament's `state` JSON snapshot (`scrubPlayerFromTournamentStates`). `getPlayers()` filters `is_deleted = 0`, `getPlayerProfile()` returns `null` for deleted players, and `updatePlayer()` refuses to write onto a deleted row; result joins keep the row, so a deleted player shows as `???` (the `common.deletedPlayer` string) in history.

Player photos are not stored in SQLite; `addPlayer` / `updatePlayer` copy the source file into `userData/photos/` (`importMedia()` in `electron/media.ts`) and store the absolute path in `photo_path`; replacing a photo unlinks the old file. Delete media only through `deleteMedia()` (`electron/media.ts`), which refuses any path outside the media folders: paths can come from an imported backup. Photos are then loaded in the renderer via the `media://` protocol (`mediaUrl(...)`), not `file://` — the protocol handler only serves files under `userData/photos` and `userData/projector`.

**State snapshots are PII-sanitized:** `toPlayer()` keeps only `id`/`name`/`nickname`/`photo_path` of each player (never `email`). If you add a field to `Player`, decide whether it may outlive a deleted player.

### Backup export/import

`electron/backup.ts` implements the Settings-page backup feature: a `.dmibak` zip containing `manifest.json` (format id + version), `data.json` (dump of all five tables, primary keys preserved) and the `photos/` / `projector/` media files. The DB stores absolute media paths in three places (`Players.photo_path`, embedded players inside `Tournaments.state`, `backgroundImage`/`logoPath` in the `projectorTheme` setting); export rewrites them archive-relative, import rewrites them back under the destination `userData`. Export reads via `getAllRowsForExport()`, which deliberately does **not** filter `is_deleted` — soft-deleted rows must round-trip or result joins break. Export writes to a temporary file, reads it back with the same `readArchive()` that import uses, and only then renames it, so a backup reported as saved can be restored. Anything a real database can contain must stay importable: `validateDump()` repairs harmless problems (a reference to a deleted structure, an unreadable running tournament) instead of refusing the file. Import is full-replace, and the order protects data:

1. The handler (`electron/ipc/backup.ts`) pauses the timer, so no tick can save over imported rows.
2. `importAllData()` validates the whole archive before any write.
3. It saves a safety backup to `userData/backups/pre-import-<ts>.dmibak`.
4. It swaps all rows in one transaction (`replaceAllData()`).
5. Only then does it extract media (entry names sanitized against zip-slip), so a failed import cannot overwrite existing photos. A failure here throws `MediaExtractionError`: the new data is already in place and the app must still reload.
6. The handler rehydrates the singleton via `tournamentManager.reloadFromDb()` (which nulls the tournament id *first* so no save() can hit a freshly imported row) and reloads every window.

**Do not switch this to `app.relaunch()`** — it strands dev against a dead vite server (vite-plugin-electron exits with the electron process) and is a no-op from an AppImage's unmounted squashfs. For any new column, table or media path, follow `/change-db-schema`. Older backups must always import; newer format versions are rejected. The path/dump logic is pure and covered by `tests/backup.test.ts`. Full design: `docs/PRD-data-import-export.md`.

### Structure data shape (watch the units)

Structures store their levels as JSON in the `data` column — a bare array of level objects (no wrapper). The level objects use `duration` in **minutes**. When a tournament is created (`createTournament` in `electron/ipc/tournaments.ts`), the levels are parsed and `duration` is multiplied by 60 — every other piece of code (`TournamentManager`, the timer tick) treats `duration` as **seconds**. If you read or write structure JSON directly, keep the unit in mind.

### Windows and routing

Three window types, all loading the same renderer bundle but routing via the URL hash:

- Main window — `/` (`ControlPanel`), `/players` (`PlayerManagement`), `/players/:id` (`PlayerProfile`), `/history` (`TournamentHistory`), `/history/:id` (`TournamentResultsView`), `/structure` (`StructureList`), `/settings` (`Settings`), `/projector-designer` (`ProjectorDesigner`)
- Projector window — `#/projector` (`ProjectorView`), opened by `openProjector()` in `electron/windows.ts`, fullscreen, no sidebar. `chooseProjectorDisplay()` picks the display. All its sizes come from `size()` (`src/components/projector/size.ts`, a share of the width, limited by the height), so nothing is cut off on any screen shape: do not add fixed pixel or `vw` sizes
- Structure editor window — `#/structure-editor` or `#/structure-editor?id=<id>` (`StructureEditor`), opened by `openStructureEditor()`. When it is already open, main sends `onOpenStructure` and the editor itself decides, asking about unsaved changes first. It blocks its own closing while there are any, so main must use `destroy()` to force it

`AppContent` in `src/App.tsx` hides the sidebar when the route is the projector or structure editor so those windows render standalone.

## Conventions and gotchas

### Shared shapes live in `shared/types.ts`

Declare anything both processes use there, once. `shared/` runs in both, so it cannot import Node, Electron or browser code.

### Prize places may have gaps

`prizes` is a sparse list of `{ place, amount }` — a blank middle prize in the creator is dropped *without renumbering* (1st=500, 3rd=200 stays exactly that). `prizeForPlace()` looks up by `place` and returns 0 for gaps. Never renumber prize places after filtering.

### Busted players live in `bustedPlayers[]`

When a player busts, their seat is cleared (`seat.player = null`) and the `Player` object is appended to `bustedPlayers[]`. There is no per-seat busted flag — an empty seat is just "no player here", and "is this player out?" means "are they in `bustedPlayers[]`?".

### The number of tables only matters for the first seating

The creator sends `tableCount`. The first draw (`seatEveryone()`) opens that many tables, but never too few to seat everyone and never more than there are players. After that, auto-merge closes tables whenever everyone fits on fewer, so a generous table count does not survive the first bust with auto-merge on.

### Build screens from `src/ui/`

`src/ui/` has the parts every screen is made of: `Page`, `Card`, `Table`, `Button`, `Field`, `Choice`, `Toggle`, `Modal`, `ConfirmationModal`, `ErrorBanner`. Use them instead of writing the classes again. They carry the accessibility: labels, focus, contrast.

- `Modal` is the browser's own modal dialog, so the keyboard cannot reach what is behind it. Render it only while it is open (`{isOpen && <Modal … />}`); then its state starts fresh every time. Pass `onEscape` only while nothing would be lost by closing, and errors as `error`, so they show above the buttons.
- A clickable table row is a `RowLink` in one cell of a `relative` row, not an `onClick` on the row, which the keyboard cannot reach.
- Use `MoneyInput` for money and `NumberInput` for whole numbers. Both tell an empty field (`null`) from 0. A plain number field ignores a comma on an English system, which turned 7,50 into 750.
- Show money with `formatMoney(amount, currency)` from `useSettings()`, with the tournament's own currency. Write French texts with ordinary spaces: `translations.ts` makes the ones before `?`, `!` and `:` non-breaking.
- `accent`, `ink-muted` and the darker text colours are readable on every background. `ink-faint` is only for hints on white and for separators.

### Failures must be visible

The packaged app has no console. When something the operator asked for fails, show it: wrap the call in `useAction()` (`src/hooks/useAction.ts`) and render `ErrorBanner`, or pass the error to `ConfirmationModal`, which stays open. Load what a page shows with `useLoad()` (`src/hooks/useLoad.ts`) and render `LoadError` when it failed: a list that could not be loaded must not look like an empty list. The main process throws a `UserError` (`electron/texts.ts`) when it can explain the problem: `useAction()` shows its message as it is, and a general one for any other error. Its other texts, such as menus and dialogs, are in the same file, in both languages. In the engine, throw instead of returning silently. A failed save never throws, because play must go on: it sets `saveFailed` in `TournamentState`, the control panel shows a permanent warning, and every later save retries. While it is set, switching or creating a tournament is refused, since the current one only exists in memory. `ErrorBoundary` and `reloadAfterCrash()` in `electron/windows.ts` recover a window that breaks.

## Project-specific skills

When the relevant scenario comes up, invoke these skills with `/<skill-name>`:

- `/add-ipc-channel` — checklist for a new request or event between the page and the main process.
- `/edit-tournament-state` — checklist for adding or changing a field on `TournamentState`, including saving and restoring it.
- `/change-db-schema` — every place a new column or table must be added, including the backup code.
- `/tournament-results` — the results/history/profile reporting model: where `TournamentResults` data comes from, the finalize/standings flow, and the soft-delete / currency-snapshot / derived-earnings rules.
