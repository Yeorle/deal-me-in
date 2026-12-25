---
name: add-ipc-channel
description: Use when adding a new IPC method that the renderer should call on the main process (DB query, tournament action, window action). Walks through every file that has to be touched, in the order that minimizes broken intermediate states.
---

# Adding a new IPC channel

The renderer can only reach the main process through the bridge in `electron/preload.ts`. Nothing checks that the three hand-written halves (`main.ts`, `preload.ts`, `types.d.ts`) agree: a misspelled channel or a wrong type passes lint, type-check, unit tests and build. Copy the channel name instead of retyping it, and run the smoke test.

## 1. Implement the work in the main process

- Database access: a new exported function in `electron/db.ts`, with a test in `tests/db.test.ts`. For a new column or table, follow `/change-db-schema`.
- Tournament action: a new method on `TournamentManager` in `electron/tournament.ts`, with a test. If it changes state, end with `this.broadcastState()`, which also saves. If it moves players, also call `this.broadcastMoves(moves)`.
- New window: create it in the handler in `main.ts`, call `hardenWindow(win)`, and register it with `tournamentManager.addWindow(win)` if it shows tournament state.

## 2. Register the handler in `electron/main.ts`

| Prefix | Used for |
| --- | --- |
| `db:<verb>-<noun>` | database reads and writes |
| `tournament:<verb>` | tournament actions |
| `window:open-<thing>` | opening a window |
| `data:<verb>`, `projector:<verb>` | backup, projector images |

Use `ipcMain.handle` by default, so the renderer can wait for the result and see errors. `ipcMain.on` is only for the fire-and-forget clock controls. Validate arguments that hold money, sizes or paths. Return something the caller can act on: an update that matched no row must not look like success.

## 3. Expose it in `electron/preload.ts`

Add the method to the `window.api` object. Do not use the raw `window.ipcRenderer` bridge for new channels; it only accepts the channels in its whitelist.

## 4. Type it in `src/types.d.ts`

Add the signature to `Window['api']` with the type it really returns, including `undefined` or `null` for a missing row. Shapes that the main process also uses are currently declared in `electron/tournament.ts` as well: change both.

## 5. Call it from the renderer

Call `window.api.<method>(...)` and show the user when it fails; a `console.error` is invisible in the packaged app. For anything that depends on the live tournament, use the `getTournamentState()` fetch plus `timer-update` pattern (`ControlPanel.tsx`, `ProjectorView.tsx`) instead of a new channel.

Then add the channel to the table in `CLAUDE.md`.

## Verify

```bash
npm run check
npx vite build && npm run test:smoke   # extend it if the new path matters during a live night
```
