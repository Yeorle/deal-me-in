# Changelog

What changed for the people who use the app. For every change in the code, see the
[commits](https://github.com/Yeorle/deal-me-in/commits/main).

## 1.2.0 (unreleased)

### New

- **A new look.** What you can use stands out from the page, and what is empty lies in it. The menu has icons, and players without a photo have their initials.
- **The clock shows its state by its colour**, on the control panel and on the projector: orange in the last minute, yellow while it is paused, blue during a break.
- **A new logo:** a D-shaped card with a spade and a dealer button.
- **Control panel.** The clock, the blinds, the next blinds and the time until the break are together at the top, and two tables fit on the screen without scrolling.
- **Busted players are listed with their place**, the last one out first.
- **Players who need a seat come first**, above the tables, and the clock says why it cannot start.
- **Buttons stay in place.** The buttons of the clock do not move when the level or the state of the clock changes.
- **Projector.** Everything is larger, and it shows up to 12 prizes instead of 10. The preview of your design looks exactly like it, only smaller.
- **New tournament.** The dialog follows the order in which you prepare a night, lists the players by name, and shows the total of the prizes next to the total of the entry fees.
- **Structures** show how long they last, and their first and last blinds.
- **Results** start with the winner, and profiles with the wins and the best finish.
- **Windows high contrast mode** shows every button and what is selected.

### Fixed

- **Ending a tournament.** The buttons that change the order of the players could be out of sight. Now they are always there.
- **Structure editor.** Large blinds were cut off in their fields.
- **The time no longer jumps** from side to side while the seconds count.
- **French.** Several texts were corrected, and durations read "2 h 05".

### Changed

- The app is slate blue, unless you chose another accent colour. **Pine replaces moss:** if you chose moss, you now have pine. The accent colour also tints the whole app a little.
- The projector is dark, unless you ever changed its design: your own design stays as it is.
- Blinds have thousands separators, such as "1,000 / 2,000".
- Some names are new: tournaments that wait are under "Other tournaments" with an "Open" button, and "Shuffle Final Table" is now "Final table draw". In French, the control panel is now "Tableau de bord".

## 1.1.0 (2026-12-25)

The first start after the update converts your data. A copy from before is kept in the
`backups` folder, next to the database.

### New

- **Backups.** Export everything to one file and restore it on any computer (Settings).
- **Idle projector.** The projector shows your logo and the time while no tournament is running.
- **"Seat…" button** to choose a seat from a list instead of dragging.
- **The projector opens on the second screen**, remembers which one you chose, and can be moved: Esc leaves full screen.
- **The clock pauses when the computer goes to sleep.**
- **The time keeps counting after the last level**, so everyone gets their own playing time. The clock used to stop.
- **Decimals in amounts**, only when there are any.
- Eliminated players can be put in the right order when a tournament ends.
- Menus, dialogs and error messages follow the language of the app.
- Everything works with the keyboard, and colours are easier to read.

### Fixed

- **Places and prizes.** Bringing back an eliminated player by mistake and eliminating them again gave them a better place and prize.
- **An entry fee typed as `7,50` was read as 750** on a computer set to English.
- **Two copies of the app** could run at once and overwrite each other's tournament. Only one can be open now.
- **Failures are visible.** If saving, archiving or anything else fails, the app says so. If the disk is full, the tournament goes on and is saved as soon as that works again.
- **After a restart**, the app opens the tournament you used last, not the newest one.
- **Number of tables.** The app opens as many as you ask for.
- **Projector.** With many prizes, the lower part of the screen was cut off.
- **Clock.** Correcting the time of the computer no longer changes the tournament clock.
- **Structure editor.** The app asks before it discards changes.
- **Statistics.** Earnings in different currencies are no longer added up.
- **On Linux**, the app starts on systems without `libfuse2`, such as current versions of Ubuntu.

### Changed

- Breaks no longer count as levels: after "Level 2" and a break comes "Level 3".
- A player who is in a running tournament cannot be deleted.
- macOS 13 or later is required.
- The French texts were revised, for example "DÉMARRER" instead of "JOUER".

## 1.0.0 (2026-07-14)

First public version.
