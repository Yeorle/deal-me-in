---
name: edit-tournament-state
description: Use when adding, removing, or changing a field on TournamentState (the shape broadcast to all windows via `timer-update`). Forces you to update both the main-process and renderer type declarations and to handle the persistence/restore round-trip, which is easy to forget.
---

# Editing the tournament state shape

`TournamentState` is the snapshot every window sees: `TournamentManager.getState()` → `broadcastState()` → `timer-update`. The saved version, written to the `state` JSON column on every change, is built separately by `getStateForSave()` and read back by `applySavedState()`.

## Files that must move together

1. **`electron/tournament.ts`**
   - The `TournamentState` interface and `getState()`.
   - For a field that is stored and not derived:
     - a private property on `TournamentManager`, set in `initialize()`;
     - `getStateForSave()`, or it is lost on restart;
     - `applySavedState()`, which restores it;
     - `clearInMemory()`, or it leaks into the next tournament. `reset()`, `finalize()` and `reloadFromDb()` all use it.
2. **`src/types.d.ts`**: the same change to the renderer's `TournamentState`, and any new shape.
3. **`src/components/`**: `ControlPanel.tsx` and `ProjectorView.tsx` each copy the snapshot into their own `TimerState`; update both. `ManagePlayersPanel` gets its data as props.
4. **If the operator chooses the value**: `TournamentCreator.tsx`, and the `tournament:create` handler in `main.ts`, which validates it and calls `initialize()`.

## Restoring old and damaged rows

`applySavedState()` runs on rows saved by any earlier version and on imported backups. Check the type of the value and fall back to a default. Do not write `state.foo ?? fallback`: that lets a value of the wrong type through, which has hung the app before. Validate everything into local variables first and assign the fields last, so a bad row cannot leave a half-restored tournament.

If the value contains player data, store only what `sanitizePlayer()` allows, and make sure `scrubPlayerFromTournamentStates()` in `db.ts` removes it when the player is deleted.

A database *column* is a different thing: see `/change-db-schema`.

## Verify

```bash
npm run check
npx vite build && npm run test:smoke
```

Add a test that saves and restores the field ("brings prizes, waiting players, chips and options back after a restart" is the model). `tests/tournament.random.test.ts` compares the whole state before and after a restart.
