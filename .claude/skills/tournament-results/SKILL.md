---
name: tournament-results
description: Use when working on tournament results, history, player profiles, the finalize/standings flow, or any per-player reporting stat (place, playtime, prize, earnings). Covers where the canonical data lives, how standings are computed, and the cross-cutting rules (soft-deleted players, currency snapshots, earnings are derived) that are easy to get wrong.
---

# Tournament results & reporting

When a tournament is finalized, one row per player is written to the **`TournamentResults`** table (`tournament_id`, `player_id`, `place`, `playtime_sec`, `prize`, `entry_fee`, `rebuys`, `add_ons`, `extra_paid`). This table is the **single source of truth** for the History pages and Player profiles. Do **not** re-derive results from the tournament `state` JSON in reporting code.

## The pipeline, end to end

1. **During play** (`electron/tournament/standings.ts`, called by the manager)
   - `eliminate()` adds to `bustedPlayers[]` and records `bustElapsed[playerId]` (when they left) and `bustNumber[playerId]` (elimination order). `bringBack()` keeps both until the player is seated again, so a mistaken un-bust is undone by busting them again.
   - `bustedPlayers[]` is in elimination order (first out = last place).
   - `entryFee`, `bustElapsed` and `bustNumber` live in the persisted `state` JSON (`electron/tournament/snapshot.ts`) so finalize survives a restart.

2. **Finalize** (`FinalizeStandingsModal` → `finalizeTournament`)
   - `getStandings()` returns provisional `StandingRow[]`: survivors (still seated/unassigned) pre-ordered by seating at places `1..n`, busted players at fixed places `n+1..total`.
   - The operator reorders survivors, and eliminated players if they were busted in the wrong order; `finalize(survivorIds, eliminatedIds)` uses the same `rankPlayers()` as the preview for places and prizes and calls `finalizeTournament` (one transaction writes the result rows **and** archives the row).
   - Playtime = when they left (`elapsedTime` for survivors, `bustElapsed[id]` for busted players) − `enteredAt[id]`, which only late entries have.
   - The alternative is `reset()` (`stopTournament`) — archives with **no** results.

3. **Reporting** (`electron/db/tournaments.ts`, `players.ts`)
   - `getArchivedTournaments()` — History list (entrants, prize pool, winner via subqueries).
   - `getTournamentResults(id)` — one tournament's meta + ranked result rows (joined to `Players`).
   - `getPlayerProfile(id)` — a player's aggregate stats + per-tournament history.
   - Renderer: `TournamentHistory`, `TournamentResultsView`, `PlayerProfile`.

## Rules that bite if you forget them

- **Earnings are derived, never stored.** Compute `prize − entry_fee − extra_paid` when reading: per row in the renderer, totals per currency in `getPlayerProfile()`. Don't add an `earnings` column.
- **Soft-deleted players.** A deleted player's row stays (FK intact) with `name = ''` and `is_deleted = 1`. Any reporting join must tolerate a blank/`NULL` name and render the `common.deletedPlayer` placeholder (`???`). Never make a results query inner-filter on `is_deleted`.
- **Currency is per-tournament.** `Tournaments.currency` is snapshotted at creation (and now also rides on `TournamentState` as `state.currency` for live views). Show historical money with `formatMoney(amount, tournament.currency)` and earnings with `<Earnings>`, always with that currency. Player-profile totals are grouped per currency (`earnings_by_currency`): never add up different ones.
- **Place is 1-based**, 1 = winner. Use `placeLabel(place, t)` (`src/utils/place.ts`) for ordinals and `formatDuration(seconds)` for playtime.

## Adding a new stat or column

- A new **per-result field** → follow `/change-db-schema` for the column (skipping its backup steps silently loses the data in every export), populate it in `finalize()` / `finalizeTournament`, and surface it in the relevant query in `electron/db/` + renderer page. New shapes go in `shared/types.ts`.
- A new **aggregate stat** (no schema change) → extend the `SELECT` in `getPlayerProfile()` and the `PlayerProfileData.stats` type, then render it.
- New IPC for any of this → follow `/add-ipc-channel`.

## Verify

```bash
npm run check
npx vite build && npm run test:smoke
```

Smoke-test the loop: create a tournament with an entry fee → bust some players → **Terminate** → reorder survivors → **Save Results & Archive** → check the History list, the results detail (places/playtime/earnings), and a player's profile (stats + history). Then delete a player and confirm they show as `???` in that tournament's results.
