# Changelog

What changed for the people who use the app. For every change in the code, see the
[commits](https://github.com/Yeorle/deal-me-in/commits/main).

## 1.4.0 (2026-12-28)

### New

- **Control the tournament from your phone.** Click the phone at the top of the control panel and scan the code. The phone needs no app and no internet, only the same Wi-Fi as the computer. Start and pause the clock, skip levels, bust players, record rebuys, give out seats, and undo, while you walk around the tables. The [guide](https://github.com/Yeorle/deal-me-in/blob/main/USER_GUIDE.md#using-a-phone) says how.
- **The seats on the projector.** While the projector is open, switch it between the clock and the seats, for example after a draw. The time and the blinds stay in view.
- **Several people can help.** Every phone and the computer show the same, and what two people do at the same moment counts once.

## 1.3.2 (2026-12-27)

### New

- **The projector follows the accent color** of the app, until you choose a background of your own. If you only ever changed something else there, such as the logo or the shadow, it follows from now on.
- **The projector design can be reset:** every setting on its own, or everything at once.
- **A readable text by itself.** Without a text color of your own, the text on the projector is light or dark, to suit the background.

### Changed

- **A new license.** Deal me in stays free, and you may run your poker nights with it anywhere, also in a club or a bar. Selling it is no longer allowed. See the [license](https://github.com/Yeorle/deal-me-in/blob/main/LICENSE).
- **The clock button shows a play or a pause icon** instead of the word.

## 1.3.0 (2026-12-27)

The first start after the update converts your data. A copy from before is kept in the
`backups` folder, next to the database.

### New

- **Undo.** One button takes back the last thing you did, and says what that was: an elimination with all the seat changes it caused, a draw, a seat, a level you skipped. Click it again to go back further.
- **Rebuys and add-ons**, each with its price, chips and time limit. When a player loses everything, "Bust" offers a rebuy, and they keep their seat. What the players paid, the average stack, the projector, the results and the earnings all count them.
- **Late registration.** Add players while the tournament runs, also someone who has never been there. Their playing time starts when they come.
- **The prizes can be changed during the tournament**, next to what the players have paid.
- **Move a player to another seat:** drag them, or click "⋯" beside their name. Nobody else moves and the clock runs on.
- **Volume and mute.** Set the volume of the sounds in the settings, or mute them in one click with the loudspeaker at the top of the control panel.
- **Player photos can be removed.** New photos are stored small, so a long list of players opens quickly. Photos you already have stay as they are; choose one again to make it small.
- **Help with a damaged database.** The app notices it at the start and offers to keep everything that can still be read, to go back to one of its own copies or a backup of yours, or to start without data. It says what is missing, and the damaged file is always kept.
- **The control panel opens where you left it**, unless that screen is not connected.

### Fixed

- **Projector design.** A slider or colour that was moved quickly could jump back to an earlier value.
- **Keyboard.** After some actions, such as an unbust, the focus was lost and Tab started at the top of the window again.

### Changed

- **The app starts in the language of your system.** If you never chose a language and your system is in French, the app is now in French. You can change it in the settings.
- Backups made with this version can only be imported by this version or a newer one. Older backups work as before.
- The app now refuses access to things it never needed, such as the camera, the microphone and your location.

## 1.2.0 (2026-12-26)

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
