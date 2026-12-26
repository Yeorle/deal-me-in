# Deal me in — User Guide

This guide walks through running a poker tournament from start to finish. No technical knowledge required.

The app has these sections, reachable from the left sidebar:

- **Control Panel** — start, run, and manage tournaments.
- **Players** — your roster of players, with a profile page for each.
- **History** — past tournaments and their results.
- **Structure** — reusable blind schedules.
- **Settings** — language, accent color, currency, and backups.
- **Projector** — design the look of the full-screen room display.

---

## 1. Before your first tournament

### Add your players

Go to **Players**. Fill in a name (required), and optionally a nickname, email, and photo, then click **Add Player**. Players appear in the table below.

- **Click a player's row** to open their **profile**, where you can change their info and photo, and review their stats and play history (see [section 8](#8-player-profiles)).
- Use **Delete** on a row to remove a player. Their personal info is cleared and they leave the roster, but their results in past tournaments are kept (they appear as `???` there). A player in a running tournament cannot be deleted until it has ended.

> The app ships with a few sample players so you can try things immediately. You can delete them once you've added your own.

### Build a blind structure

A *structure* is the schedule of blind levels your tournament follows. Go to **Structure** → **Create New Structure** (this opens a separate editor window).

- Give the structure a **name** and a **starting chip** count.
- Click **Add Level** to add a blind level. Each level has a small blind, big blind, ante, and a **duration in minutes**. New levels pre-fill by doubling the previous blinds — adjust as needed.
- Click **Add Break** to insert a break (used by the projector's "next break" countdown).
- **Drag the ⠿ handle** on any row to reorder levels and breaks, or use the **↑ / ↓** buttons.
- **Save & Close** when done. If you close the window or open another structure with unsaved changes, the app asks first.

> The app ships with two sample structures ("Standard Turbo" and "Deep Stack").

---

## 2. Creating a tournament

On the **Control Panel**, click **New Tournament** and fill in:

- **Tournament name** (required).
- **Structure** — which blind schedule to use.
- **Number of tables** and **Max players / table** — how the room starts out. The number of tables is filled in to fit your players; change it if you want more. A warning appears if there are not enough seats. With auto-merge on, tables close as soon as everyone fits on fewer.
- **Auto-Balance Tables** — when on, the app moves players (and pauses the clock) when tables become uneven by 2 or more. Who moves is drawn at random.
- **Auto-Merge Tables** — when on, the app collapses a table once the remaining players fit on fewer tables. The clock pauses.
- **Shuffle Final Table** — when on, the app pauses the clock and draws new seats for everyone once the remaining players fit on one table. This is **on** unless you switch it off.
- **Entry fee** — the amount each player pays to enter, in your chosen currency. Type decimals with a point or a comma, such as `7.50` or `7,50`. A player's earnings for the tournament are their prize minus this fee, so a player who doesn't cash ends up negative. Leave it at 0 for a free game.
- **Prize distribution** — add a payout amount per finishing place. Empty places are ignored.
- **Select players** — everyone on your roster starts selected. Click a player who is **not** playing to remove them, or use Deselect All and pick the players yourself.

Next to the buttons, the app says what is still missing. When everything is there, click **Create Tournament**. If another tournament is running, it is paused, and you can go back to it later. Players start **unassigned** — they aren't seated yet.

---

## 3. Seating players

Open the **Players** tab of the running tournament on the **Control Panel**.

- Click **Randomize** to seat all unassigned players across tables automatically.
- Once there are tables, you can also **drag** an unassigned player onto an empty seat, or click **Seat…** and choose one, for example after bringing someone back. The first seating always uses **Randomize**.
- Use the **search box** to find a specific player.

The clock **cannot be started until every player is seated** — a reminder appears if players are still unassigned.

---

## 4. Running the clock

On the Control Panel tournament card:

- **Play / Pause** controls the level timer. The current level, time remaining, and blinds are shown.
- The timer advances levels automatically. After the last level its blinds stay, and the clock keeps counting how long everyone has played until you pause it or end the tournament.
- If the computer goes to sleep, the clock pauses. Press **Play** when you are back.

> If auto-balance or auto-merge moves players, the clock pauses and a **Seat Movements** popup shows exactly who moved, from where, to where, and why. Resume with **Play** when the room is ready.

> If the app shows a red message that **changes are not being saved**, keep it open and free up some disk space. The tournament goes on, and the message disappears with the next action that can be saved.

### Busting and un-busting players

On the **Players** tab:

- Click **Bust** on a seated player when they're eliminated. Their seat empties and "players remaining" decreases. The app then auto-balances or auto-merges if enabled.
- Click **Unbust** to bring a player back. They return to **unassigned** and need a seat (**Randomize**, **Seat…** or drag) before the clock can start.
- Clicked Unbust by mistake? Just **Bust** the player again before giving them a seat: they get their original place and playing time back.

---

## 5. The projector display

Click **Projector** on the tournament card to open a full-screen window for the room. If a second monitor or projector is connected, it opens there and leaves your controls visible. It shows:

- The wall clock, total elapsed time, and a **countdown to the next break**.
- The big level countdown, current blinds/ante, and the **next** level's blinds. Before a break, it shows the blinds that follow it. During the last level it says so.
- **Players remaining / total entries** and the **average stack**.
- The **prizes** (up to 12 places).

The clock changes its color when players should look up: orange in the last minute of a level, yellow while the clock is paused, blue during a break. Otherwise it follows your own design.

It updates live and needs no interaction. While no tournament is running, it shows your logo and the time.

- **Wrong screen?** Press **Esc** on the projector window to leave full screen, drag it to the right screen, and press **F11** (**Ctrl+Cmd+F** on a Mac). The app remembers the screen for next time.
- **Close it** with **Close projector** on the tournament card. The tournament keeps running.

---

## 6. Ending a tournament

When you're done, click **Terminate** on the tournament card. This opens the **Finalize Standings** dialog so the results get recorded correctly:

- **Eliminated players** are already placed by the order they busted out (first out = last place). Their time played is how long they lasted. If two players were busted in the wrong order, correct it with the arrows.
- **Players still in** are listed at the top. Use the **↑ / ↓** arrows to put them in their finishing order (1st, 2nd, …). Usually you'll just confirm the winner.
- Each row shows the place, time played, prize, and **earnings** (prize minus the entry fee).

Then choose:

- **Save Results & Archive** — records every player's place, playtime, and earnings, and moves the tournament to **History**.
- **Archive without results** — files the tournament away with no per-player results (History then shows “–” instead of a winner and a prize pool). The app asks you to confirm, because this cannot be undone.
- **Cancel** — keeps the tournament running; nothing is saved.

> You can have several tournaments open, but **only one clock runs at a time**. The others are paused and appear under **Other Running Tournaments** with a **Switch to** button. Switching, or creating a new tournament, pauses the current one. Tournaments are saved automatically. When you reopen the app, the one you used last is restored, paused.

---

## 7. History

The **History** section lists every past tournament with its date, name, structure, number of players, winner, and prize pool.

**Click a tournament** to open its results page:

- A summary (structure, entrants, entry fee, prize pool, total duration).
- The full **rankings** — place, player, time played, prize, and earnings. Green earnings mean a profit, red a loss.
- Click any (non-deleted) player to jump to their profile.

Use **Delete** on a row to permanently remove a tournament and its results. This cannot be undone.

---

## 8. Player profiles

Click any player in the **Players** list to open their profile:

- **Player info** — edit name, nickname, email, and photo, then **Save**.
- **Statistics** — tournaments played, total playtime, total earnings, best finish, wins, and number of cashes.
- **Play history** — every tournament they entered, with date, place, playtime, and earnings. Click a row to open that tournament's results.

---

## 9. Settings

Under **Settings** you can change:

- **Language** — English or Français, also for the menus and messages.
- **Accent color** — the highlight color used across the app.
- **Currency** — how amounts are shown (EUR / USD / GBP / CHF). Decimals only appear when there are any. The currency is recorded with each tournament when it's created, so past results keep the currency they were played in.

Changes apply immediately to every open window.

### Backing up your data

- **Export all data** saves a single `.dmibak` file containing all players, tournaments, structures, results, settings and photos.
- **Import backup** restores a backup file. Everything currently in the app is replaced; a safety backup of the pre-import data is saved first, to the `backups` folder inside the app's data folder. If some photos could not be restored, the app says which ones. The data folder is:
  - Linux: `~/.config/deal-me-in/`
  - macOS: `~/Library/Application Support/deal-me-in/`
  - Windows: `%APPDATA%\deal-me-in\`

Backups contain player names, emails and photos unencrypted — store them accordingly.
