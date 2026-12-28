# CLAUDE.md

Guidance for Claude Code (claude.ai/code) in this repository. It lists the commands and the
rules that are easy to break. How things work is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
and why in [docs/DECISIONS.md](docs/DECISIONS.md): read the section on an area before changing it.

The app runs live poker nights. A wrong place, prize or lost tournament cannot be repaired
afterwards, so correctness and visible failures come before everything else.

## Commands

- `npm run dev`: the app with hot reload, in its own data folder.
- `npm run check`: everything CI's `checks` job runs (formatting, lint, types, unit tests, `vite build`). Run it before every commit. `npm run format` fixes the formatting.
- `npm run test:smoke`: plays tournaments in the built app (`npx vite build` first). Run it after touching `electron/`, IPC, dialogs, packaging or dependencies: a missing native module passes every other check. `SMOKE_APP=<executable>` tests a packaged app.
- `npm run screens`: saves a picture of every screen of the built app in `screens/` (`npx vite build` first), to compare before and after a change of the design. `ONLY=projector ACCENT=slate npm run screens` takes only the pictures with that word in their path, in that accent colour.
- `npm run icons`: draws the logo and every icon from `build/logo.svg`. Never edit `public/logo.png`, `build/icon.png` or `build/icon.icns`.
- `npx vitest run tests/tournament.test.ts -t "part of a name"`: one test. `RANDOM_PLAYS=5000 npx vitest run tests/tournament.random.test.ts`: more random tournaments; a failure prints the seed and the shortest sequence of actions.
- `node .github/website.mjs && npx vite preview --outDir _site`: the website in `website/`, with example downloads.
- `npm run build`: the installer for this system, in `release/<version>/`. **A packaged app opens the user's real data and converts it.** Set `DEAL_ME_IN_DATA_DIR` to an empty folder whenever you start one.

## Where things are

- `electron/`: the main process. It owns the database (`db/`), the live tournament (`tournament/`), files and windows.
- `src/`: the pages (React). Shared parts in `src/ui/`, hooks in `src/hooks/`.
- `shared/`: types (`types.ts`) and the contract between the two (`ipc.ts`). No dependencies.

ESLint forbids imports between `electron/` and `src/`. The two talk only through `window.api`.

## Checklists

Use these skills; they name every place that has to change together:

- `/add-ipc-channel`: a new request or event between a page and the main process.
- `/edit-tournament-state`: a field on the tournament, including saving and restoring it.
- `/change-db-schema`: a column or table. **One that is missing from the backup code is lost in every export.**
- `/tournament-results`: results, history, profiles and money.

## Rules

### The tournament

- **Rules go into the modules, side effects into `manager.ts`.** `clock.ts`, `seating.ts`, `standings.ts`, `rebuys.ts`, `money.ts`, `undo.ts` and `snapshot.ts` change one plain object and know nothing of Electron, the database or windows.
- **Every action that changes the tournament goes through `act()` in `manager.ts`**, or undo takes it back without saying so. What must survive an undo, such as a new name, is changed in all copies.
- **Pages never keep a copy of the tournament.** They render what `useTournamentState()` returns. `null` means that it has not arrived yet, not that nothing runs (`isActive` is false).
- **People waiting for a seat count as playing.** Never take away a seat they need, or the night is blocked: Play is disabled while anyone waits.
- **"Is this player out?" means "are they in `bustedPlayers`?"** An empty seat says nothing. The order of that list decides the places.
- **Never remove a player from a running tournament**: everyone below would move up a place, prizes included. The roster refuses to delete them (`getRunningTournamentsWithPlayer()`).
- `bustElapsed` and `bustNumber` stay after an un-bust until the player is seated again: busting them before that corrects a mistake.
- Draw with `shuffle()`; `sort(() => Math.random() - 0.5)` is not fair.
- Level durations are **minutes** in a stored structure and **seconds** in a tournament. `toLevels()` converts, once.
- **Prize places can have gaps.** `prizes` is a list of `{ place, amount }`; never renumber it.
- A saved state can come from any version or be damaged. `readSnapshot()` checks the type of every field; `state.foo ?? fallback` lets wrong types through and has hung the app before.

### Data

- `TournamentResults` is the only source for history and statistics. Never derive them from the `state` JSON.
- Earnings are `prize − entry_fee − extra_paid`, computed when shown and never stored. Never add up different currencies.
- **Never edit a released migration** (`electron/db/migrations.ts`); add one.
- A deleted player's row stays, without a name (`is_deleted = 1`), so joins must tolerate it. Keep personal data out of the state: only what `toPlayer()` copies, never `email`.
- **Phones are shown the tournament as well.** A new field with a path or personal data has to be left out in `stateForPhones()` (`electron/phone/requests.ts`), and what a phone may ask for is only what `shared/phone.ts` lists.
- Delete images only with `deleteMedia()`: paths can come from an imported backup.
- The order of steps in an import protects the data ([ARCHITECTURE.md](docs/ARCHITECTURE.md#backups)). Older backups must always import. Do not use `app.relaunch()`.
- `better-sqlite3` is a native module: it stays `external` in `vite.config.ts`.

### Failures must be visible

The installed app has no console. When something the operator asked for fails, say so on the screen.

- In a page, run actions with `useAction()` and load data with `useLoad()`, and show `ErrorBanner` or `LoadError`. A list that could not be loaded must not look empty.
- In the main process, throw; never return as if it had worked. Throw a `UserError` (`electron/texts.ts`) when the operator can do something about it: the page shows its message as it is.
- A failed save does not throw, because play must go on. It sets `saveFailed`, the control panel shows a warning, and every later save tries again. Until one works the tournament only exists in memory, so creating or switching to another one is refused.

### Screens

- Build them from `src/ui/`, which carries labels, focus and contrast. Do not write the classes again.
- Render a `Modal` only while it is open, so its state starts fresh. Pass `onEscape` only while closing loses nothing, and errors as `error`.
- A clickable table row is a `RowLink` in a `relative` row, not an `onClick` on the row.
- `MoneyInput` for money, `NumberInput` for whole numbers. Both tell an empty field (`null`) from 0.
- Show money with `formatMoney(amount, currency)` and the tournament's own currency.
- `projector` from `useSettings()` is complete, `projectorDesign` only has what the operator chose. Store nothing else, or it stops following the accent colour.
- On the projector, take every size from `size()`. Pixels or `vw` cut something off on some screens.
- Raised (`shadow-raised`) is what can be used, sunken (`bg-surface-well shadow-well`) is what is empty or switched off. Windows high contrast mode finds them by these classes (`src/index.css`).
- The `danger` button confirms what cannot be undone. The button that asks for it is a quiet one.
- Nothing on the clock panel or the projector may move when the time, the level or the state changes: the operator has the mouse on the button.
- A heading inside a page or dialog is a `SectionTitle`.
- Texts in the accent colour are `text-accent-700`: `accent` itself is too light on the page. `ink-faint` is only for hints on white and for separators. The other `ink` colours can be read on white, on the page and on what is sunken.
- What the clock is doing comes only from `clockPhase()`, `clockLabel()` and `CLOCK_COLORS` (`src/utils/clock.ts`). Always show the label with the colour.
- A time that counts goes into `Digits`, or it moves what is around it every second: our font has no tabular figures.
- Show blinds and chips with `formatNumber()`, and durations with `formatDuration()`, both from `useSettings()`.
- **Write every text in English and French:** pages in `src/i18n/translations.ts`, the main process in `electron/texts.ts`. In French, type ordinary spaces before `?`, `!` and `:`.

### Documentation

Each fact has one place: using the app in `USER_GUIDE.md`, how it works in `docs/ARCHITECTURE.md`, rules here. `tests/docs.test.ts` checks that links and file names in them exist. Add what people will notice to `CHANGELOG.md`.
