---
name: edit-tournament-state
description: Use when adding, removing, or changing a field on TournamentState (the shape broadcast to all windows via `onTournamentState`). Covers the persistence/restore round-trip, which is easy to forget.
---

# Editing the tournament state shape

The tournament is one object, `Tournament` in `electron/tournament/state.ts`. The windows see `TournamentState` (`shared/types.ts`), which `TournamentManager.getState()` builds from it.

## Files that must move together

1. **`electron/tournament/state.ts`**: the field on `Tournament` and its starting value in `emptyTournament()`. If the operator chooses it, also in `NewTournament`. That is enough for it to be saved, and to be cleared with the tournament.
2. **`electron/tournament/snapshot.ts`**, `readSnapshot()`: read it back. The compiler insists.
3. **If windows show it**: `TournamentState` in `shared/types.ts` and `getState()` in `manager.ts`. A value that can be computed belongs only here, not in `Tournament`.
4. **`src/components/`**: the windows get the state from `useTournamentState()` and pass it on as it is, so a new field is there at once. The control panel is in `control/`, the projector in `projector/`.
5. **If the operator chooses the value**: `src/components/creator/` (the field, and its rules in `tournamentForm.ts`), `CreateTournamentConfig` in `shared/types.ts`, and `checkConfig()` and `createTournament` in `electron/ipc/tournaments.ts`.

## Restoring old and damaged rows

`readSnapshot()` runs on rows saved by any earlier version and on imported backups. Check the type of the value and fall back to a default. Do not write `state.foo ?? fallback`: that lets a value of the wrong type through, which has hung the app before.

If the value contains player data, store only what `toPlayer()` keeps, and update every function that has to find players in a saved state:

- `statePlayers()` in `electron/db/saved-state.ts`: renames, removing email addresses, and whether someone is in a running tournament.
- `removePlayer()` in the same file: deleting a player.
- `rewriteStatePhotoPaths()` in `electron/backup.ts`: otherwise a backup keeps the path of the photo on this computer.

A database *column* is a different thing: see `/change-db-schema`.

## Verify

```bash
npm run check
npx vite build && npm run test:smoke
```

Add a test that saves and restores the field ("brings prizes, waiting players, chips and options back after a restart" is the model). `tests/tournament.random.test.ts` compares the whole state before and after a restart.
