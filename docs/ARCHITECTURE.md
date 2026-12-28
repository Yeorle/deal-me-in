# Deal me in — Architecture

Deal me in is an Electron desktop app for running live poker tournaments: a blind-level
timer, table seating with automatic balancing/merging, player and structure management,
prize pools, per-player results history, and a full-screen projector display.

This document describes how the system is put together. Why it is built this way is in
[DECISIONS.md](./DECISIONS.md), and the rules that are easy to break are in
[CLAUDE.md](../CLAUDE.md).

## Contents

1. [Tech stack](#tech-stack)
2. [Repository layout](#repository-layout)
3. [Process model](#process-model)
4. [Main process](#main-process)
   - [The tournament engine (`tournament/`)](#the-tournament-engine-tournament)
   - [The database layer (`db/`)](#the-database-layer-db)
   - [The bridge between the processes (`shared/ipc.ts`)](#the-bridge-between-the-processes-sharedipcts)
   - [Phones (`phone/`)](#phones-phone)
5. [Renderer](#renderer)
6. [Data model](#data-model)
7. [Tournament lifecycle](#tournament-lifecycle)
8. [Settings and i18n](#settings-and-i18n)
9. [Media and assets](#media-and-assets)
10. [Backups](#backups)
11. [Build and packaging](#build-and-packaging)
12. [Tests](#tests)

---

## Tech stack

| Concern | Choice |
| --- | --- |
| Desktop shell | Electron 45 (macOS 13 or later) |
| UI | React 19 + React Router 7 (`HashRouter`) |
| Language | TypeScript (`electron/`, `src/` and their common types in `shared/`) |
| Build / dev | Vite 8 + `vite-plugin-electron` (`npm run dev` is the only dev command) |
| Persistence | SQLite via `better-sqlite3` (synchronous, WAL mode) |
| Styling | Tailwind CSS 3 (semantic tokens in `tailwind.config.ts`: `surface`, `ink`, `accent`, `panel`, `line`, …) |
| Packaging | electron-builder → DMG / NSIS / AppImage |

## Repository layout

```
electron/            Main process (Node context)
  main.ts            App entry: data folder, single instance, startup and quitting
  windows.ts         The three windows, the menu, sending events to the pages
  ipc/               Request handlers by topic
  preload.ts         Builds window.api from shared/ipc.ts
  tournament/        The live tournament: rules (clock, seating, standings), snapshot, manager
  db/                SQLite: connection, migrations, and the queries by topic
  phone/             Serves the page for phones, and the encrypted connection to them
  backup.ts          Full-data backup export/import (.dmibak zip, path rewriting)
  recovery.ts        What to do at startup when the database is damaged
  rescue.ts          Reads what can still be read of a damaged database
  media.ts           Player photo and projector image files, media:// protocol
  display.ts         On which screen the projector opens, and where the control panel
  texts.ts           Menus, dialogs and errors in both languages
src/                 Renderer (React SPA, no Node access)
  App.tsx            HashRouter routes + sidebar shell
  components/        The pages, by topic (see below)
  ui/                The parts every page is made of
  hooks/             Loading data, running actions, the live tournament
  i18n/              Settings, translations (en/fr), accent colours
  phone/             The page for phones: its connection, the clock and the players
  utils/             Formatting and other small helpers
  window.d.ts        Declares window.api
shared/              Used by both processes (no Node, Electron or browser)
  types.ts           Common types
  ipc.ts             The contract between the processes
  phone.ts           What a phone may ask for, and how the connection is encrypted
public/              Static assets served at / (default avatar, logo)
build/               The logo as SVG, and the icons drawn from it
docs/                This documentation; archive/ is history
website/             The page at yeorle.github.io/deal-me-in: plain HTML, CSS and one script
tests/               Unit tests, the smoke test that plays in the real app, pictures of its screens
.claude/skills/      Repo-local checklists (add-ipc-channel, edit-tournament-state, …)
```

## Process model

Electron splits the app into a privileged **main process** and sandboxed **renderer
processes**. The design principle here is strict: *the main process owns all state;
renderers are disposable views*.

```
┌────────────────────────── Main process ──────────────────────────┐
│                                                                   │
│   SQLite (better-sqlite3, WAL)      TournamentManager singleton   │
│   userData/poker_manager.db   ◄──── levels · tables · seats       │
│   userData/photos/*                 busted · timer · prizes       │
│   userData/projector/*                     │                      │
│                                            │ broadcastState()     │
│              ipcMain.handle/on             ▼ after every mutation │
└───────────────┬───────────────────── webContents.send ───────────┘
                │ requests                   │ onTournamentState      
                │                            │ onSeatMoves              
                │                            │ onSettingsUpdate, onSoundCue  
┌───────────────┴────────────────────────────▼─────────────────────┐
│  Renderer windows (same bundle, routed by URL hash)               │
│   #/            Main control window (also plays sound cues)       │
│   #/projector   Fullscreen room display                           │
│   #/structure-editor[?id=N]   Standalone structure editor         │
└───────────────────────────────────────────────────────────────────┘
```

Key consequences:

- **Renderers never mirror tournament state.** They fetch it once on mount (`window.api.getTournamentState()`) and then re-render from each `onTournamentState` broadcast, which carries the *entire* `TournamentState` snapshot.
- **Every mutation broadcasts and persists.** The manager writes the state to SQLite and then pushes the snapshot to every registered window. `addWindow()` also sends one snapshot right away, but a new page is not listening yet, so the fetch on mount is what makes a new window render.
- **Windows must be registered.** `tournamentManager.addWindow(win)` subscribes a window to broadcasts and auto-unsubscribes on `closed`. The main and projector windows are registered; the structure editor is intentionally not (it only edits DB rows and never shows live state).
- **`HashRouter` is mandatory** because production loads the bundle via `file://`, where path-based routing cannot work.
- **Pages get no permission** such as the camera, notifications or the location: `refusePermissions()` in `windows.ts` answers no to all of them. A page that ever needs one has to be allowed there.

## Main process

### The tournament engine (`tournament/`)

The tournament is one plain object (`Tournament` in `state.ts`). Around it are modules with
the rules, which know nothing of Electron, the database or windows, and one manager with
all the side effects:

| File | Contains |
| --- | --- |
| `state.ts` | the `Tournament` object and how a new one starts |
| `clock.ts` | real time into tournament time: levels, late ticks, sleep |
| `seating.ts` | draws, merging, balancing, the final table |
| `standings.ts` | eliminations, places and prizes |
| `rebuys.ts` | rebuys and add-ons |
| `money.ts` | sums: what was paid, and the chips on the tables |
| `undo.ts` | copies of the tournament from before each action |
| `snapshot.ts` | writing and reading the `state` column |
| `manager.ts` | `TournamentManager`: applies one action, saves once, tells the windows once |

`index.ts` creates the one instance the app uses.

**Player location model.** A player is in exactly one of three places:

1. seated — referenced by some `seat.player`;
2. `unassignedPlayers[]` — in the tournament but not seated (freshly created tournament, or just un-busted);
3. `bustedPlayers[]` — eliminated. Seats have no "busted" flag; an empty seat is just empty, and "is this player out?" means "are they in `bustedPlayers`?". The order of `bustedPlayers` is the finishing order (first out = last place).

**Clock.** It measures elapsed time, it does not count ticks:

- It runs on `performance.now()`, which only moves forward. Correcting the system clock does not affect the tournament. Tests pass their own time source to the `TournamentManager` constructor.
- Starting it records when the segment started plus the `timeLeftInLevel`/`elapsedTime` at that instant, then runs a 250 ms `setInterval`. The control panel does not offer Play while anyone is waiting for a seat; the engine does not check, because a dialog that paused a running clock must be able to resume it.
- Each tick recomputes both values from that anchor, so a late tick never loses time.
- When the computer goes to sleep, `pauseForSleep()` pauses the clock at that moment (`powerMonitor` in `main.ts`). As a fallback, a tick that comes more than a minute after the previous one means the computer slept unannounced, and the clock is paused as of the previous tick.
- Broadcasts (and therefore SQLite writes) are gated on the whole-second value changing, keeping writes at ~1/sec.
- Level rollover is a loop, so one late tick can cross several levels. Each new segment is anchored exactly where the previous level ended. After the final level its blinds stay and the elapsed time keeps counting.
- Sound cues are emitted at level/break start, at the ≤5 s warning crossing, and on elimination — to one window: the control panel, or another one if that is closed.

Manual playhead controls (`setTimeLeftInLevel`, `goToNextLevel`, `goToPreviousLevel`)
re-anchor the timer if it is running. `goToPreviousLevel` has "media-player" semantics:
more than 10 s into a level restarts the level; otherwise it jumps to the previous one.

**Seating.** `tidyTables()` runs after every bust, and when the last waiting player has been
seated, but not after the first draw: the operator gets the number of tables they asked for.
It applies, in this order:

1. **Final-table shuffle** (if `shuffleFinalTable` and >1 table and all remaining players fit one table): gather all seated *and unassigned* players, shuffle, reseat everyone on table 1.
2. **Auto-merge** (if `autoMerge`): if the field fits into N−1 tables, remove the last table and distribute its players into empty seats elsewhere, then recursively re-check.
3. **Auto-balance** (if `autoBalance`): while `max − min ≥ 2` players across tables, move one player at a time, drawn at random, from the fullest to the emptiest table.

Moving a player by hand (`seatPlayer()` with someone who has a seat) tidies nothing: evening out the
tables could send them straight back. The next elimination does.

People waiting for a seat count as playing, so a merge never takes away seats they need.
`unbustPlayer()` opens a new table when the room is full, which closes again by itself if it
turns out not to be needed. Nobody else moves until the player sits down.

Every function returns the `SeatMove[]` that happened (`'random' | 'manual' | 'merge' |
'balance' | 'final-table' | 'undo'`). The manager sends them with `onSeatMoves`, and `SeatMovePopup`
in the control panel shows them. If players had to move because of a merge, a balance or the
final table, the clock pauses.

**Undo.** Every action of the operator goes through `act()` in the manager. It copies the
`Tournament` first and, if the action changed something, keeps the copy in `UndoHistory`. If the
action fails halfway, the copy takes its place. `undo(id)` goes back by one:

- The actions on players bring back the whole copy except the clock, which kept running. `movesBetween()` finds out who has to sit somewhere else, and pauses the clock if anyone does.
- The actions on the clock bring back only the clock, moved on by the time played since (`undoJump()`).

So a new action that changes the tournament must go through `act()`. A change that is made
outside of it, such as a new name from the roster, has to be made in all the copies as well, or
the next undo would silently take it back. The history lives in memory only.

**Standings and finalize.** See [Tournament lifecycle](#tournament-lifecycle).

### The database layer (`db/`)

`initDB()` opens `userData/poker_manager.db` with WAL mode and `foreign_keys = ON`,
runs the migrations, and seeds 10 demo players and
2 demo structures on first run.

**Migrations** are numbered functions in `migrations.ts`. SQLite's `user_version` counts those
that have run. An existing database is copied to `backups/` before it is changed, and all
missing migrations run in one transaction, so an update either succeeds completely or
changes nothing. The first one, `baseline`, accepts databases from before versions were
counted, in any earlier shape. Changes to the `state` JSON *content* are not migrated here;
`readSnapshot()` handles them with defaults (see the `/edit-tournament-state` skill).

**Damage.** `main.ts` does not call `initDB()` itself but `openOrRecoverDatabase()` in
`recovery.ts`. It first looks for damage (`findDamage()` in `damage.ts`) with SQLite's
`quick_check`, on a connection that only reads: closing any other one writes the `-wal` file into
the database. If there is damage, or opening fails because of it, the operator chooses in a dialog
of the system: what can still be read, a copy from `backups/`, another file, an empty database, or
quitting. A locked file, missing rights, a full disk or data from a newer version are not damage:
they end the start with a message, as does any other error.

- **What can be read** comes from `rescue.ts`: whole tables if possible, otherwise row by row, and
  tournaments column by column, since the columns after a long `state` share its pages. It passes
  the same checks as a backup, so exporting, importing and deleting work afterwards. Everything
  that is missing is listed, before and after.
- **A replacement** is always a new file, `poker_manager-new.db`, checked and brought up to date.
  Only then is the damaged file copied to `poker_manager-damaged-….db`, its `-wal` and `-shm` moved
  there, and the new file renamed over it. In this order there is a database at every moment, and
  the old `-wal` never lies next to the new one. Whatever fails changes nothing.
- An empty file is a first start that was cut short (`isNewDatabase()`), unless a `-wal` or a folder
  with images or copies shows that there was data.

All query functions are thin, synchronous prepared statements. Multi-statement writes
(`finalizeTournament`, `replaceAllData`) run inside `db.transaction()`.

### The bridge between the processes (`shared/ipc.ts`)

`shared/ipc.ts` is the contract, and the reference for what exists:

- **`ApiRequests`**: what the page can ask. `window.api.<name>(...)` returns a promise of the result and rejects if the handler throws.
- **`ApiEvents`**: what the main process announces. `window.api.<name>(callback)` subscribes and returns the function that unsubscribes.

Everything else follows from it. `preload.ts` builds `window.api` out of the listed names, so nothing else is reachable from the page. `electron/ipc/` has one file of handlers per topic, and `ipc/index.ts` only compiles if every request has one of the right type. Handlers refuse requests that do not come from the app's own page.

Types are not checked while the app runs, so handlers check what matters themselves: money, table sizes, paths and setting names.

### Phones (`phone/`)

`phoneRemote` lets phones in the same network control the running tournament. It is off until the
operator opens the dialog with the code, and goes off again when they close it and no phone is left.

| File | Contains |
| --- | --- |
| `remote.ts` | `PhoneRemote`: the server, the code, the phones and their connections |
| `channel.ts` | the encryption of one connection; `src/phone/channel.ts` is the other end |
| `requests.ts` | runs what a phone asks for, after checking it, and leaves out what it must not see |
| `pages.ts` | the files a phone may load |
| `addresses.ts` | which address of the computer a phone can probably reach |

**The page** is `phone.html`, built next to `index.html`. `src/phone/connection.ts` puts a `window.api`
in place that has only `PHONE_REQUESTS` and `PHONE_EVENTS` (`shared/phone.ts`), so hooks and
components of the app work there as they are. During development it comes from Vite.

**Letting a phone in.** The QR code is `http://<address>:<port>/#<secret>`; browsers never send the part
after `#`. The phone says which secret it has with a name derived from it, both sides send a random
number, and from the secret and both numbers each direction gets an AES-256-GCM key. Messages are
numbered, so nothing can be changed, repeated or left out. The first thing a new phone gets is a
secret of its own. Once it has stored that, the code is used up and the dialog shows the next one.
Secrets live in memory only, so after a restart every phone has to scan again.

**What a phone asks for** goes through the same handlers as the pages. It also sends the id of the
tournament on its screen, and is refused if the computer has opened another one. `nextLevel`,
`previousLevel` and `buy` say what the operator saw, so two people doing the same thing do it once.
State and settings are sent without file paths (`stateForPhones()`, `settingsForPhones()`): a new
field with a path or personal data has to be left out there.

**Others act meanwhile.** With phones, a dialog no longer stops everyone else. So a dialog that decides
something final says what it was about: `finalizeTournament` is refused if anything has happened since
the places were shown, and the sheet of a player on the phone stops offering actions. After an import
every connection starts again, because the ids of the new data can be the same.

**Without the code** anyone in the network can still connect, so that must cost little: files are read
once, connections are limited for each address, idle ones end, and only the page of the app may open a
WebSocket.

**Losing the connection.** The app sends something at least every two seconds. After six seconds of
silence, or right after it is unlocked, the phone starts a new connection and shows nothing of the
tournament until it has one. A request that was on its way is never sent again: the phone asks the
operator to check.

## Renderer

`src/App.tsx` mounts `SettingsProvider` → `SoundCuePlayer` → `HashRouter`. The sidebar
is hidden for the projector and structure-editor routes so those windows render
standalone.

| Route | Component | Purpose |
| --- | --- | --- |
| `/` | `ControlPanel` | The operator hub: clock panel, player/level/prize tabs, list of the other open tournaments, opens creator & finalize modals |
| `/players` | `PlayerManagement` | Roster CRUD (add form + table), soft delete with confirmation |
| `/players/:id` | `PlayerProfile` | Edit info/photo; aggregate stats and per-tournament history from `TournamentResults` |
| `/history` | `TournamentHistory` | Archived tournaments list (winner, prize pool, entrants) |
| `/history/:id` | `TournamentResultsView` | Full rankings of one archived tournament |
| `/structure` | `StructureList` | Structure cards; opens the editor window |
| `/structure-editor` | `StructureEditor` | Separate window; edits one structure, asks before it discards changes |
| `/projector` | `ProjectorView` | Separate fullscreen window; room display themed by the projector settings |
| `/settings` | `Settings` | Language / accent color / currency / sounds / backup |
| `/projector-designer` | `ProjectorDesigner` | Theme editor for the projector (background, text color, logo, shadow/outline) with live preview |

Where things are:

- **`src/components/control/`**: the control panel. `LiveTournament` shows the loaded tournament: `ClockPanel` and the tabs (`SeatingPanel`, `LevelsTable`, `PrizesPanel`). `TournamentActions` are the buttons beside its name, and `OtherTournaments` switches to another one. `FinalizeStandingsModal` ends a tournament, and `SeatMovePopup` says who has to move.
- **`src/components/projector/`**: the projector (`LiveDisplay` or `SeatsDisplay`, as the operator chooses with `setProjectorView`, or `IdleDisplay` when nothing runs) and its designer, whose preview is the same `LiveDisplay` in a smaller `ProjectorScreen`. `theme.ts` turns the design into CSS and derives the colours of the panels from it; all sizes come from `size.ts` and are measured on `ProjectorScreen`, not on the window. `seatsLayout.ts` arranges the tables as large as they can be on that screen.
- **`src/components/creator/`** and **`src/components/structure/`**: the form for a new tournament, and the structures. What the forms accept is decided in `tournamentForm.ts` and `structureForm.ts`, which know nothing of React and are covered by `tests/forms.test.ts`.
- **`src/components/`**: the other pages.
- **`src/ui/`**: the parts every screen is made of, such as `Button`, `Modal`, `Table`, and `MoveButtons` to change an order without dragging.
- **`src/utils/clock.ts`**: what the clock is doing (`clockPhase()`), how to say it (`clockLabel()`) and the colours for it (`CLOCK_COLORS`). The control panel and the projector both take them from there. Phases without a colour of their own are calm: the accent colour, or on the projector the operator's design.
- **`src/hooks/`**: `useTournamentState()` gives a window the tournament as the main process last announced it. `useLoad()` loads what a page shows, and can say that it failed. `useAction()` runs what the operator asked for and keeps the error to show.

Text and money go through `useSettings()`: `t()` and `tn()` for texts (`tn` picks singular or plural), and `formatMoney(amount, currency?)`. Pass the tournament's own currency; without one it uses the settings. Decimals only show when there are any.

## Data model

Five tables (see [migrations.ts](../electron/db/migrations.ts)):

```
Players            id · name · nickname · email · photo_path · is_deleted
                   (legacy DBs may also carry an unused total_winnings column)
Structures         id · name · starting_chips · data(JSON: Level[])
Tournaments        id · name · start_date · end_date · status('running'|'archived') ·
                   state(JSON) · entry_fee · currency · structure_id · structure_name
TournamentResults  id · tournament_id(FK, CASCADE) · player_id(FK, no cascade) ·
                   place · playtime_sec · prize · entry_fee ·
                   rebuys · add_ons · extra_paid ·
                   UNIQUE(tournament_id, player_id)
Settings           key · value        (language, accentColor, currency, projectorTheme, sound;
                   and the app's own: activeTournamentId, projectorDisplayId,
                   controlPanelPlace)
```

Design rules that everything else depends on:

- **Snapshots over joins for money/labels.** `Tournaments` copies `entry_fee`, `currency`, and `structure_name` at creation time, and `TournamentResults` copies `entry_fee` per row — so history stays correct when settings or structures change or get deleted later.
- **`TournamentResults` is the canonical reporting source.** History and profile pages query it (via `getTournamentResults` / `getPlayerProfile` with their aggregate SQL); nothing re-derives results from the `state` JSON.
- **Earnings are never stored.** `earnings = prize − entry_fee − extra_paid` is computed on read: per row in the renderer, totals per currency in `getPlayerProfile()`.
- **Soft delete.** `deletePlayer()` sets `is_deleted = 1`, blanks `name` (legacy `NOT NULL`), nulls the PII columns, deletes the photo file, and scrubs the player from every tournament's `state` JSON snapshot. `getPlayers()` filters deleted rows and `getPlayerProfile()` returns `null` for them; result joins keep them, rendered as `???` (`common.deletedPlayer`). The handler refuses it while the player is in a running tournament: without them, everyone below would move up a place, prizes included.
- **State snapshots are PII-sanitized.** `toPlayer()` keeps only `id`/`name`/`nickname`/`photo_path` of each player — never `email`.
- **Units gotcha.** `Structures.data` stores level `duration` in **minutes**; the `createTournament` handler multiplies by 60 once, and everything downstream (engine, timer, state JSON) is in **seconds**.
- **`state` JSON round-trip.** `toSnapshot()` stores the whole `Tournament` object and `readSnapshot()` rebuilds it (including `entryFee` and `bustElapsed`, so finalize survives an app restart). `readSnapshot()` checks the type of every field and falls back to a default, for rows written by older versions or damaged ones.

## Tournament lifecycle

```
TournamentCreator ──createTournament──►   initialize()
   structure levels (min→sec), selected players, options, prize list,
   entry-fee/currency/structure-name snapshot
        │   players start UNASSIGNED; status='running' row inserted
        ▼
 randomizeSeating / drag-to-seat        (clock can't start while anyone
        │                                is unassigned)
        ▼
 running: start/pause · level moves · bustPlayer ⇄ unbustPlayer
        │                │
        │                └── every bust → tidyTables()        
        │                    (final-table shuffle ▸ merge ▸ balance)
        ▼
   ┌────────────────────────────┐
   │  FinalizeStandingsModal    │  getStandings(): busted players have fixed
   │  operator orders survivors │  places from elimination order; survivors are
   └──────┬──────────┬──────────┘  pre-ordered by seating for the operator
          │          │
   finalize(ids)   "skip" → stopTournament → reset()
          │          │
          ▼          ▼
  TournamentResults  (no results)
  rows written       │
          └────┬─────┘
               ▼
        status='archived', end_date set (with the results, in one transaction)
        close()  →  no tournament loaded, all windows told
```

Details worth knowing:

- **Places and playtime.** `bustPlayer()` records the elapsed time and an elimination number for the player; both are kept after an un-bust until the player is seated again, so an un-bust by mistake is undone exactly by busting them again. `rankPlayers()` lists survivors first, then eliminated players from last out to first out, and assigns places and prizes in that order. Survivors played until now.
- **Late registration.** `enterPlayers()` adds people from the roster, who wait for a seat like someone who was brought back. `enteredAt` holds the elapsed time when they came, which `rankPlayers()` takes off their playtime.
- **Rebuys and add-ons.** `buy()` adds a line to `purchases` with the price and the chips of that moment, so changing the offer later (`setOffers()`) does not change what was paid. All sums in `money.ts` come from that list. `removePurchase()` corrects one that was recorded by mistake long ago, when undoing would take back too much. Someone who still plays keeps their seat; someone who is out comes back, and unlike an un-bust their old elimination is forgotten at once. The results store the two counts and `extra_paid`.
- **`finalize(survivorIds, eliminatedIds)`** takes the order the operator confirmed for both groups. Unknown ids are ignored and players left out keep their order after the others, so nobody is dropped from the results.
- **`reset()` vs `finalize()`** both archive the tournament and unload it; only `finalize()` stores results.
- **Multiple running tournaments.** Creating a tournament while another runs first saves the old one; both stay `status='running'`. The ControlPanel lists the others and `switchTournament(id)` re-hydrates the singleton from any running row (always paused after a switch). On app startup, `load()` resumes the running tournament that was last in use, paused.

## Settings and i18n

Settings live in the SQLite `Settings` key/value table, not in localStorage — so all
windows share them. `SettingsProvider` fetches on mount, subscribes to the
`onSettingsUpdate` (sent to every window after each change), checks the
raw values with `parseSettings()`, and exposes `{ language, accentColor, currency,
projector, sound, t(), tn(), formatMoney(), formatNumber(), formatDuration(), set*, updateProjectorTheme(), updateSound() }` via `useSettings()`.

- **Texts of the main process** (menus, dialogs, errors) are in `electron/texts.ts`, since the two processes share no code outside `shared/`. `applyLanguage()` sets the language for them.
- **Language**: until the operator chooses one, nothing is stored and the language of the system counts, also after the import of a backup without one. `chooseLanguage()` in the main process decides, and `getPageSettings()` gives the pages the result, so menus and pages cannot differ. The pages show nothing until they have the settings.
- **i18n**: `translations.ts` holds flat `en`/`fr` dictionaries; `TranslationKey` is derived from the `en` object so `t()` is fully typed. `{placeholders}` are interpolated by `translate()`.
- **Accent theming**: `applyAccent()` writes the palette of the accent colour (`src/i18n/accents.ts`) onto CSS custom properties, which the Tailwind tokens refer to. That includes the page (`surface-sunken`), what is empty (`surface-well`) and the calm clock (`panel`). `tests/utils.test.ts` checks that every text can be read on them. `moss`, from before 1.2, is read as `pine`.
- **Currency**: the *app* currency setting applies to new tournaments. Anything about an existing tournament, live or archived, must use its own snapshot: `formatMoney(amount, tournament.currency)`.
- **Projector theme**: a JSON blob under the `projectorTheme` key, with only what the operator chose. `parseDesign()` (`src/i18n/projectorDesign.ts`) reads it and drops what is not valid, so a corrupt value can never break the projector window. `resolveDesign()` fills in the rest: the background from the accent colour, a text colour that can be read on it, and the defaults. `useSettings()` gives both, `projector` to show and `projectorDesign` to know what was chosen.
- **Sound**: a JSON blob under the `sound` key, `{ volume, isMuted }`. The volume is never 0, so muting is the only way to be silent and keeps the volume for later. A damaged value counts as full volume.

## Media and assets

Player photos and projector images are **not** stored in SQLite. They are files in
`userData/photos/` and `userData/projector/` with a `<timestamp>-<rand><ext>` name, and the
database has the absolute path.

- **Projector images** are copied as they are, because they fill a large screen.
- **Player photos** are made small in the page, when they are picked (`shrinkPhoto()` in
  `src/utils/photo.ts`): at most 400 px, as WebP. Chromium reads every format it can show there
  and turns photos the way the phone was held. The page sends the bytes, and `storePhoto()`
  only takes a small WebP file and chooses its name. Photos from before 1.3 stay as large as
  they came; `Avatar` reads them only when they are in view.

Renderers load them via
the custom **`media://` protocol** (`media://local/<encodeURIComponent(path)>` →
`net.fetch(file-url)`), because in dev the renderer origin is `http://` and Chromium
blocks `file://` images from non-file origins. The handler refuses paths outside
`userData/photos` and `userData/projector` (403), so the renderer has no
arbitrary-file-read primitive. The protocol must be registered as
privileged *before* `app.ready`. File paths from `<input type="file">` are resolved
with `webUtils.getPathForFile` in the preload (the old `File.path` is empty under the
sandbox).

Sound cues are bundled mp3s in `src/assets/sounds/`, played only in the primary window
(see the timer engine section). `src/utils/sounds.ts` plays them with the volume of the settings,
and changes that at once for one that is playing.

## Backups

`backup.ts` writes everything to one `.dmibak` file, a zip archive:

```
manifest.json     format name and version, app version, date, number of rows
data.json         all five tables, with their ids
photos/           player photos
projector/        projector background and logo
```

The database has full paths to images in three places: `Players.photo_path`, the players inside
`Tournaments.state`, and `backgroundImage` and `logoPath` in the `projectorTheme` setting. In a
backup they are relative to the archive; an import turns them into paths on this computer and
drops any other path.

**Export** includes deleted players, because results refer to them. It writes to a temporary
file, reads that back with the same checks an import does, and only then gives it its name. A
backup that is reported as saved can be restored.

**Import** replaces everything. The order protects the data:

1. The handler (`ipc/backup.ts`) pauses the clock, so nothing is saved over the imported rows.
2. The whole archive is checked. Until here nothing has been written.
3. The current data is saved to `backups/pre-import-….dmibak`.
4. All rows are replaced in one transaction.
5. The images are written, last, so an import that fails cannot overwrite existing photos. If
   some cannot be written, the new data is already in place, and a `MediaExtractionError` says so.
6. In both cases `tournamentManager.reloadFromDb()` comes next: it drops the tournament in memory
   without saving it and loads the imported one. Only then may anything wait for the operator,
   such as the dialog about missing images: until this step, any save would overwrite imported
   rows.
7. Every window reloads.

`validateDump()` repairs what is harmless, such as a reference to a structure that was deleted,
or a running tournament that cannot be read. A backup of a real database must never be refused.
Backups from older versions of the app always import; a newer format version is refused.

## Build and packaging

- `npm run dev` — Vite dev server + Electron with HMR for both processes.
- `npm run build` — type-check → `vite build` (renderer to `dist/`, main/preload to `dist-electron/` via `vite-plugin-electron`) → `electron-builder` (config in `electron-builder.json5`; artifacts under `release/<version>/`, git-ignored). Releases are built on GitHub: see [RELEASING.md](./RELEASING.md).
- The packaged page gets a strict content security policy, added by `injectCsp` in `vite.config.ts`. Development runs without it, because hot reload needs inline scripts.
- `electronFuses` in `electron-builder.json5` switches off what the packaged app does not need, such as running as Node. Two stay on for a reason: the debugger, which the smoke test uses, and the privileges of `file://`, without which the pages stay empty. Changing the fuses breaks the signature that Electron has on macOS, so the app must be signed afterwards. electron-builder does that, but in a pull request only with `CSC_FOR_PULL_REQUEST`.
- `npm run icons` — draws `public/logo.png` (windows, favicon, projector) and the icons in `build/` from `build/logo.svg`, the only one to edit. electron-builder takes `icon.icns` for macOS, where the tile has a margin, and `icon.png` for Windows and Linux.
- `npm run lint` — ESLint over the repo with `--max-warnings 0`.
- **`better-sqlite3` is a native module**: it is declared `external` in the main-process build options (`rolldownOptions` in `vite.config.ts`; if that setting stops working, the build still succeeds but the app cannot start, which only the smoke test notices) and loaded from `node_modules` at runtime. Since version 13 it ships ready-made Node-API binaries that work in both Node and Electron, so nothing is compiled on install or when packaging (`npmRebuild` is off), and the tests can use real SQLite. Do not try to bundle it.
- Each part is type-checked on its own (`npm run typecheck`): `electron/` without browser globals, `src/` without Node, `shared/` without either, plus `tests/` and the configuration files in the root. All extend `tsconfig.base.json`.

## Tests

| Tests | What they cover |
| --- | --- |
| `tests/tournament.test.ts` | the engine, with Electron and the database replaced |
| `tests/tournament.random.test.ts` | random tournaments, checked against the rules that must always hold |
| `tests/db.test.ts` | the database and a full backup round trip, with real SQLite in a temporary folder |
| `tests/backup.test.ts` | reading, checking and rewriting backups |
| `tests/recovery.test.ts` | finding damage in real files, and every way back to work |
| `tests/phone.test.ts` | the connection to phones with real sockets, and everything it must refuse |
| `tests/ipc.test.ts`, `tests/texts.test.ts` | the handlers, and the texts of the main process |
| `tests/forms.test.ts`, `tests/utils.test.ts` | the rules of the forms, the state of the clock, amounts, translations, colours |
| `tests/sounds.test.ts` | the volume of the sounds, and how it is stored |
| `tests/projector.test.ts` | the colours and sizes on the projector, and the stored design |
| `tests/docs.test.ts` | links and file names in the documentation |
| `tests/website.test.ts` | the website links to every file of a release, and has all its own files |
| `tests/smoke/app.smoke.ts` | the real app through its real interface |
| `tests/screens/app.screens.ts` | nothing: it saves pictures of every screen (`npm run screens`) |

The unit tests run in plain Node with `vitest.config.ts`, which is separate from `vite.config.ts`
so that the Electron plugins do not start. On GitHub, `.github/workflows/ci.yml` runs
`npm run check`, then packages the app on Linux, Windows and macOS and runs the smoke test
against each package.

## The website

`website/` is one page without a build step. It loads nothing from other servers: the font lies
next to it. `.github/website.mjs` puts it together in `_site/` with the logo, and replaces
`{win-x64.exe}` and the like with the files of the latest release, so nobody has to change links
by hand. It stops if a file is missing. To look at the page:

```bash
node .github/website.mjs && npx vite preview --outDir _site
```

`.github/workflows/website.yml` publishes it on GitHub Pages after a change on `main` and when a
release is published. Drafts do not count: before the first release there is no website.

The clock at the top (`website/clock.js`) repeats the rule of `clockPhase()` and the colours of
`CLOCK_COLORS`. The pictures of the app show invented names: the demo players of a new
installation are famous, and on a public page that would look like a recommendation by them.
