# Deal me in

A desktop application for running live poker tournaments — blind-level timer, table seating with automatic balancing and merging, player management, prize pools, and a full-screen projector display for the room.

Built with Electron, React and TypeScript.

> **Looking for how to actually run a tournament?** See the [User Guide](./USER_GUIDE.md).

## Features

- **Blind-structure timer** — counts down each level, advances automatically, and supports break levels.
- **Reusable structures** — build blind schedules (small/big blind, ante, duration, breaks) in a drag-to-reorder editor and reuse them across tournaments.
- **Player roster** — manage players with nickname, email and photo, stored locally.
- **Live seating** — randomize seating, drag players onto seats, and bust / un-bust players.
- **Auto-balance & auto-merge** — keeps tables even and collapses tables as players bust out, showing exactly which players moved and why.
- **Entry fees & prize pools** — set an entry fee and configure payouts per finishing place; net earnings (`prize − entry fee`) are tracked per player.
- **Projector view** — a full-screen display (wall clock, elapsed time, next break, current/next blinds, players remaining, average stack, prize distribution) for a second monitor.
- **Finalize & results** — ending a tournament opens a standings dialog (operator orders any still-seated players) that records each player's finishing place, time played, and earnings.
- **Tournament history** — a dedicated section listing past tournaments; open one to see full rankings with playtime and earnings.
- **Player profiles** — click a player to edit their info and see aggregate stats (tournaments, total playtime, total earnings, best finish, wins, cashes) plus a detailed play history.
- **Multiple tournaments** — keep several tournaments open and switch between them (one clock runs at a time).
- **Full-data backup** — export everything (players, tournaments, structures, results, settings, photos) to a single `.dmibak` file and restore it on any machine, with a safety backup saved before each import.
- **Localization & theming** — English / French, several accent colors, and EUR / USD / GBP / CHF currency formatting.

## Screenshots

| Tournament management | Player editing |
| --- | --- |
| ![Tournament management](./docs/images/tournament_manage.png) | ![Player editing](./docs/images/player_edit.png) |

## Technology

| Concern | Choice |
| --- | --- |
| Desktop shell | [Electron](https://www.electronjs.org/) |
| UI | [React 18](https://react.dev/) + [React Router](https://reactrouter.com/) (HashRouter) |
| Language | [TypeScript](https://www.typescriptlang.org/) |
| Build / dev server | [Vite](https://vitejs.dev/) + `vite-plugin-electron` |
| Persistence | [SQLite](https://www.sqlite.org/) via [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) |
| Styling | [Tailwind CSS](https://tailwindcss.com/) |
| Packaging | [electron-builder](https://www.electron.build/) (DMG / NSIS / AppImage) |

## Architecture

The app is split across Electron's two processes:

- **Main process** (`electron/`) owns all stateful logic — the SQLite database, the live tournament state, and window creation.
- **Renderer process** (`src/`) is a thin React view. It never holds the source of truth for a tournament; it mutates state through IPC and re-renders from `onTournamentState` events.

The two sides talk **only** through `window.api`. [`shared/ipc.ts`](./shared/ipc.ts) lists every request and event with its types; the preload script is built from it, and every request has a handler in `electron/ipc/`.

```
electron/
  main.ts        app lifecycle
  windows.ts     control panel, projector and structure editor windows
  ipc/           request handlers by topic
  tournament.ts  TournamentManager singleton — the live tournament state
  db/            better-sqlite3 setup, migrations, queries, demo data
  preload.ts     builds window.api from the contract
shared/
  ipc.ts         contract between the two processes
  types.ts       common types
src/
  App.tsx        routing + sidebar shell
  components/    React UI (control panel, projector, editors, modals)
  i18n/          translations, settings context, theming
  utils/         formatting helpers
```

The live tournament is a **main-process singleton** (`tournamentManager`). State is persisted to SQLite after every mutation and is restored (always paused) on startup. See [`CLAUDE.md`](./CLAUDE.md) for a detailed contributor's map of the IPC channels, persistence model, and the seating/balancing algorithms.

### Data storage

Everything lives in the `deal-me-in` folder of the OS user-data directory:

- Linux: `~/.config/deal-me-in/`
- macOS: `~/Library/Application Support/deal-me-in/`
- Windows: `%APPDATA%\deal-me-in\`

Running from source (`npm run dev`) uses a separate `deal-me-in-dev` folder, so
development never touches the installed app's data. To work with real data, export a
backup from the installed app and import it in development.

The folder contains:

- `poker_manager.db` — players, structures, tournaments, per-player **tournament results**, and app settings (SQLite, WAL mode).
- `photos/` — copies of player photos referenced by absolute path from the database.
- `projector/` — copies of projector background/logo images.
- `backups/` — automatic pre-import safety backups written before a backup import.

On first run the database is seeded with a few sample players and two sample structures.

Deleting a player is a **soft delete**: the row is kept (so historical results stay
linked) but its personal info is cleared and it's hidden from the roster. Such a
player shows as `???` in past results.

## Development

```bash
npm install        # first time
npm run dev        # Vite dev server + Electron with hot-module reload
```

After installing, `npm run dev` is the only command needed for local development.

Node.js 22.12 or later is required.

## Quality checks

```bash
npm run check        # formatting, lint, type-check, unit tests and production build
npm run test:smoke   # plays a short tournament in the built app (run the check first)
```

CI runs the check, then packages the app on Linux, Windows and macOS and runs the smoke
test against each package.

## Building a release

```bash
npm run build      # tsc type-check (app + configs) → vite build → electron-builder packaging
```

Artifacts are written to `release/<version>/`. Targets are configured in
[`electron-builder.json5`](./electron-builder.json5): DMG (macOS), NSIS installer
(Windows x64), and AppImage (Linux).

## License

The source code in this repository is licensed under the [MIT License](LICENSE).

This license applies to the software only. The sound effects in `src/assets/sounds/`
are NOT covered by the MIT License. They are sourced from Pixabay and remain
subject to the Pixabay Content License. See [src/assets/sounds/CREDITS.md](src/assets/sounds/CREDITS.md)
for details and per-file attribution.