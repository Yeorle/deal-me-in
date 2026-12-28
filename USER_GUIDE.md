# Deal me in — User Guide

This guide walks through running a poker tournament from start to finish. No technical knowledge required.

The app has these sections, reachable from the left sidebar:

- **Control panel** — start, run, and manage tournaments.
- **Players** — your roster of players, with a profile page for each.
- **History** — past tournaments and their results.
- **Structures** — reusable blind schedules.
- **Settings** — language, accent color, currency, sounds, and backups.
- **Projector** — design the look of the full-screen room display.

The window opens where you left it last time, in the same size. If that screen is not connected anymore, it opens in the middle of the main one.

---

## 1. Before your first tournament

### Add your players

Go to **Players**. Fill in a name (required), and optionally a nickname, email, and photo, then click **Add player**. Players appear in the table below. Those without a photo are shown with their initials. The app keeps a small copy of the photo; your file is not changed. JPEG, PNG and WebP pictures work; HEIC photos from an iPhone have to be converted first.

- **Click a player's row** to open their **profile**, where you can change their info and photo, and review their stats and play history (see [section 8](#8-player-profiles)).
- Use **Delete** on a row to remove a player. Their personal info is cleared and they leave the roster, but their results in past tournaments are kept (they appear as `???` there). A player in a running tournament cannot be deleted until it has ended.

> The app ships with a few sample players so you can try things immediately. You can delete them once you've added your own.

### Build a blind structure

A *structure* is the schedule of blind levels your tournament follows. Go to **Structures** → **Create new structure** (this opens a separate editor window).

- Give the structure a **name** and the number of **starting chips**.
- Click **Add level** to add a blind level. Each level has a small blind, big blind, ante, and a **duration in minutes**. New levels pre-fill by doubling the previous blinds — adjust as needed.
- Click **Add break** to insert a break (the app then counts down to it).
- **Drag the ⠿ handle** on any row to reorder levels and breaks, or use the **↑ / ↓** buttons. **Remove** deletes a row.
- **Save & close** when done. If you close the window or open another structure with unsaved changes, the app asks first.

The **Structures** page then shows how long each structure lasts, and its first and last blinds.

> The app ships with two sample structures ("Standard Turbo" and "Deep Stack").

---

## 2. Creating a tournament

On the **Control panel**, click **New tournament** and fill in:

- **Tournament name** (required).
- **Structure** — which blind schedule to use.
- **Players** — everyone on your roster starts selected. Click a player who is **not** playing to remove them, or use **Deselect all** and pick the players yourself.
- **Number of tables** and **Max players / table** — how the room starts out. The number of tables is filled in to fit your players; change it if you want more. If there are not enough seats, the number of selected players turns red. With auto-merge on, tables close as soon as everyone fits on fewer.
- **Auto-balance tables** — when on, the app moves players (and pauses the clock) when tables become uneven by 2 or more. Who moves is drawn at random.
- **Auto-merge tables** — when on, the app collapses a table once the remaining players fit on fewer tables. The clock pauses.
- **Final table draw** — when on, the app pauses the clock and draws new seats for everyone once the remaining players fit on one table.
- **Entry fee** — the amount each player pays to enter, in your chosen currency. Type decimals with a point or a comma, such as `7.50` or `7,50`. A player's earnings for the tournament are their prize minus this fee and any rebuys, so a player who doesn't cash ends up negative. Leave it at 0 for a free game.
- **Prize distribution** — add a payout amount per finishing place, with **+ Add place** for more. Empty places are ignored. **Total entry fees** and **Total prizes** show whether they match.
- **Late registration** — the level until which new players may enter, or empty for no limit. It includes the break after that level.
- **Rebuys** — switch this on if players may buy in again. Enter the price, how many chips they get, and until which level. The app suggests the entry fee and the starting chips.
- **Add-ons** — the same for extra chips that everyone still in can buy once, often during the first break.

The three options for the tables are **on** unless you switch them off.

At the bottom, the app says what is still missing. When everything is there, click **Create tournament**. If another tournament is running, it is paused, and you can go back to it later. The players don't have a seat yet.

---

## 3. Seating players

On the **Control panel**, the **Players** tab lists everyone who needs a seat first, above the tables.

- Click **Randomize** to seat all of them across the tables automatically.
- Once there are tables, you can also **drag** a waiting player onto an empty seat, or click **Seat…** and choose one, for example after bringing someone back. The first seating always uses **Randomize**.
- Someone sits in the wrong place? **Drag** them to an empty seat, or click **⋯** beside their name and choose one. Nobody else moves, and the clock runs on.
- Use the **search box** to find a specific player.

The clock **cannot be started until every player is seated**. Until then, **Play** is switched off, and a label above it says how many players need a seat.

---

## 4. Running the clock

The clock is at the top of the **Control panel**, with the time left, the blinds, the next blinds, and the time until the next break.

- **Play / Pause** starts and stops it. The buttons beside it go to the previous and the next level. Going back first restarts the level, unless it has only just begun.
- **Drag the slider** under the clock to change the time left in the level.
- The timer advances levels automatically. After the last level its blinds stay, and the clock keeps counting how long everyone has played until you pause it or end the tournament.
- If the computer goes to sleep, the clock pauses. Press **Play** when you are back.
- A sound plays when a level or a break starts, a few seconds before it ends, and when a player is out. The **loudspeaker** at the top mutes the sounds, and another click brings them back as loud as before. Their volume is in the [settings](#9-settings).

The color of the clock says what it is doing, here and on the projector:

- **Orange** — the last minute of a level or a break.
- **Yellow** — paused.
- **Blue** — a break.
- At any other time it is calm: a dark shade of your accent color, or your own design on the projector.

> If the app moves players to other seats, the clock pauses and a **Seat changes** popup shows exactly who moved, from where, to where, and why. Resume with **Play** when the room is ready.

> If the app shows a red message that **changes are not being saved**, keep it open and free up some disk space. The tournament goes on, and the message disappears with the next action that can be saved.

### Adding players who come late

Click **+ Player** above the tables, choose who has arrived, and click **Add**. Someone new only needs a name: type it under **Someone new**. Use **Add to the roster** when there are several.

They need a seat, like everyone else: **Randomize**, **Seat…** or drag. If the room is full, a table opens for them. The clock runs on, and their playing time starts now. They count as entries, and each pays the entry fee.

If you set a limit for late registration, the app says so in this dialog when it is over. It still lets you add someone: that is up to you.

### Rebuys and add-ons

If the tournament has rebuys:

- **A player loses all their chips and buys in again:** click **Bust** as usual, then **Rebuy** instead of **Bust**. They keep their seat and were never out.
- **A player who is already out buys in again:** click **Unbust**, then **Rebuy**. They need a seat. **Unbust** without a rebuy is for correcting a mistake: nothing is paid.
- **A player who is still in** buys a rebuy or an add-on with **⋯** beside their name. It also shows what they have bought.
- **You recorded one by mistake:** right away, use **Undo**. Later, click **⋯** and **Remove**: only the payment and the chips go, and nothing else changes. For a player who is out, click the rebuys below their name.

The app counts every rebuy and add-on in what the players have paid, in the average stack, and in the earnings of the results. When the time you set is over, **Bust** no longer offers a rebuy, but you can still allow one with **⋯** or **Unbust**.

Did you forget to switch rebuys on, or does the limit move? Click **Rebuys and limits** on the **Prizes** tab. What has been bought already keeps its price.

### Changing the prizes

The **Prizes** tab shows what the players have paid, what they can win, and what is left. When someone comes late or buys in again, there is more to win: click **Change prizes** and enter the new amounts. The projector shows them at once.

### Undoing a mistake

**Undo**, above the tables, takes back the last thing you did, and says what that was: a player you added, a bust or an unbust, a seat, a move, a draw, a rebuy, the prizes, a level you skipped, or a change of the time. Click it again to go back further. In a small window, only the dialog says what it was.

- **Players:** everyone gets back the seat and the place they had, also when a table was closed or players were moved because of the mistake. If someone has to change seats again, the clock pauses and the **Seat changes** popup says who. The clock keeps its time.
- **Clock:** it goes back to where it would be without the change. If you skipped a level by mistake 20 seconds ago, you get the old level back, 20 seconds further on.

The app forgets what can be undone when you close it, open another tournament, or end this one.

### Busting and un-busting players

On the **Players** tab:

- Click **Bust** on a player when they're eliminated, and confirm. Their seat empties, and they move to the **Busted** list, which shows everyone's place and how many players are left. The app then auto-balances or auto-merges if enabled.
- Click **Unbust** to bring a player back. They need a seat (**Randomize**, **Seat…** or drag) before the clock can start.
- Clicked Unbust by mistake? Just **Bust** the player again before giving them a seat: they get their original place and playing time back.

### Using a phone

You can walk around the tables and control the tournament from your phone. The phone needs no app and no internet, only the same Wi-Fi as the computer.

1. Click the **phone** at the top of the **Control panel**. A code appears.
2. Scan it with the camera of the phone, and open the link.

The phone has two pages. **Clock** starts and pauses the clock, skips levels and changes the time left; its color says the same as on the computer. **Players** lists the tables: tap a player to bust them, to record a rebuy or an add-on, or to give them another seat. There is no second question on the phone, but **Undo** takes back the last thing anyone did, on the phone or at the computer.

Everything else stays on the computer: new tournaments, late players, prizes, results and settings.

- **Several phones** can be connected. Each needs a code of its own: after one was scanned, the next one appears.
- **Both at once:** the computer and the phones always show the same. If two people skip the same level or record the same rebuy at the same time, it counts once. A **Seat changes** list that someone has read and closed also closes everywhere else.
- **While you end the tournament** at the computer, someone can still bust a player with a phone. The app then saves nothing, shows the new places, and asks you to check them again.
- **When you lock the phone** or leave the room, the connection ends. It comes back by itself. Until then the phone shows nothing of the tournament, because it could be wrong. The tournament goes on, on the computer.
- **To disconnect a phone,** click the phone on the control panel again. Closing the app disconnects all of them: next time, scan a new code.

Whoever scans the code can control the tournament, so do not show it on the projector. What the phone and the computer say to each other is encrypted, with a key that is in the code. In a bar or a club, the hotspot of your phone is still the better choice: it is only for you, and some guest networks keep devices apart.

The phone cannot open the page? See [troubleshooting](./docs/TROUBLESHOOTING.md#during-a-tournament).

---

## 5. The projector display

Click **Open projector** at the top of the **Control panel** to open a full-screen window for the room. If a second monitor or projector is connected, it opens there and leaves your controls visible. It shows:

- The wall clock, total elapsed time, and a **countdown to the next break**.
- The big level countdown in [its colors](#4-running-the-clock), current blinds/ante, and the **next** level's blinds. Before a break, it shows the blinds that follow it. During the last level it says so.
- The **prizes** (up to 12 places).
- **Players** still in, of all who entered, the number of **rebuys**, and the **average stack**.

It updates live and needs no interaction. While no tournament is running, it shows your logo and the time.

**Show the seats.** While the projector is open, the control panel has a switch for it: **Clock** or **Seats**. **Seats** shows who sits where, table by table, so everyone finds their place after a draw. Players without a seat are named at the bottom. The time and the blinds stay at the top. Switch back with **Clock**.

- **Wrong screen?** Press **Esc** on the projector window to leave full screen, drag it to the right screen, and press **F11** (**Ctrl+Cmd+F** on a Mac). The app remembers the screen for next time.
- **Close it** with the **×** beside **Clock** and **Seats** on the **Control panel**. The tournament keeps running.
- **Your own design:** the projector has the colors of the app, and changes with the accent color. Under **Projector** in the sidebar you can choose your own background, text color and logo, and add a shadow or an outline to the texts. The preview shows the result. What you don't choose goes on following the app: with a light background, for example, the text turns dark.
- **Going back:** **Reset** beside a setting takes back only that one, and **Reset everything** the whole design.

---

## 6. Ending a tournament

When you're done, click **Terminate** at the top of the **Control panel**. The clock pauses, and this opens the **Finalize standings** dialog so the results get recorded correctly:

- Players **still in** are listed at the top. Use the **↑ / ↓** arrows to put them in their finishing order (1st, 2nd, …). Usually you'll just confirm the winner.
- **Busted** players are already placed by the order they busted out (first out = last place). Their playtime is how long they lasted. If two players were busted in the wrong order, correct it with the arrows.
- Each row shows the place, playtime, prize, and **earnings** (prize minus everything they paid).

Then choose:

- **Save results & archive** — records every player's place, playtime, and earnings, and moves the tournament to **History**.
- **Archive without results** — files the tournament away with no per-player results (History then shows “–” instead of a winner and a prize pool). The app asks you to confirm, because this cannot be undone.
- **Cancel** — goes back to the tournament, and the clock goes on if it was running. Nothing is saved.

> You can have several tournaments open, but **only one clock runs at a time**. The others are paused and appear on the **Control panel** under **Other tournaments**, with an **Open** button. They are below the open tournament, or first when none is open. Opening another one, or creating a new one, pauses the current one. Tournaments are saved automatically. When you reopen the app, the one you used last is restored, paused.

---

## 7. History

The **History** section lists every past tournament with its date, name, structure, number of players, winner, and prize pool.

**Click a tournament** to open its results page:

- The **winner**, and a summary (structure, players, entry fee, prize pool, duration).
- The full **standings** — place, player with their rebuys and add-ons, playtime, prize, and earnings. Green earnings mean a profit, red a loss.
- Click any (non-deleted) player to jump to their profile.

Use **Delete** on a row to permanently remove a tournament and its results. This cannot be undone.

---

## 8. Player profiles

Click any player in the **Players** list to open their profile:

- **Statistics** at the top — wins, cashes (finishes with a prize), best finish, tournaments played, total playtime, and total earnings.
- **Player info** — edit name, nickname, email, and photo, then **Save**. **Remove the photo** takes the photo away; until you save, **Keep the photo** brings it back.
- **Play history** — every tournament they entered, with date, place, playtime, and earnings. Click a row to open that tournament's results.

---

## 9. Settings

Under **Settings** you can change:

- **Language** — English or Français, also for the menus and messages. Until you choose one, the app uses French on a French system and English on any other.
- **Accent color** — slate, pine, terracotta, plum or charcoal. It is used for the main buttons and highlights, and tints the whole app a little.
- **Currency** — how amounts are shown (EUR / USD / GBP / CHF). Decimals only appear when there are any. The currency is recorded with each tournament when it's created, so past results keep the currency they were played in.
- **Sounds** — switch them on or off, and set their volume. **Play a sound** lets you hear it. On the control panel, the loudspeaker does the same as the switch.

Changes apply immediately to every open window.

### Backing up your data

- **Export all data** saves a single `.dmibak` file containing all players, tournaments, structures, results, settings and photos.
- **Import backup…** restores a backup file. Everything currently in the app is replaced; a safety backup of the pre-import data is saved first, to the `backups` folder inside the app's data folder. If some photos could not be restored, the app says which ones. The data folder is:
  - Linux: `~/.config/deal-me-in/`
  - macOS: `~/Library/Application Support/deal-me-in/`
  - Windows: `%APPDATA%\deal-me-in\`

If your data is ever damaged, the app says so when it starts and offers to go back to a backup: see [troubleshooting](./docs/TROUBLESHOOTING.md#the-app-does-not-start).

Backups contain player names, emails and photos unencrypted — store them accordingly.
