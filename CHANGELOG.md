# Changelog

What changed for the people who use the app. For every change in the code, see the
[commits](https://github.com/Yeorle/deal-me-in/commits/main).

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

- **Places and prizes.** Bringing back an eliminated player by mistake and eliminating them again gave them a better place and prize. Deleting a player from the roster during a tournament moved everyone below them up.
- **An entry fee typed as `7,50` was read as 750** on a computer set to English.
- **Two copies of the app** could run at once and overwrite each other's tournament. Only one can be open now.
- **Failures are visible.** If saving, archiving or anything else fails, the app says so. If the disk is full, the tournament goes on and is saved as soon as that works again.
- **Several tournaments.** After one ended, the others could not be reached until the app was restarted. After a restart, the app opens the one you used last.
- **Number of tables.** The app opens as many as you ask for.
- **Projector.** With many prizes, the lower part of the screen was cut off.
- **Structure editor.** "Create New Structure" could overwrite the structure that was still open. The app now asks before it discards changes.
- **Clock.** Correcting the time of the computer no longer changes the tournament clock.
- **Backups** are checked after they are saved, and data from every earlier version can be restored.
- **On Linux**, the app starts on systems without `libfuse2`, such as current versions of Ubuntu.

### Changed

- macOS 13 or later is required.
- The French texts were revised, for example "DÉMARRER" instead of "JOUER".

## 1.0.0 (2026-07-14)

First public version.
