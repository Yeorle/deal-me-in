# Troubleshooting

## During a tournament

**The controls are gone.** Start the app again, or press Ctrl+Shift+M in the projector window
(on a Mac, click the app in the Dock). There is only ever one copy running, so this brings
back the window with your tournament.

**The projector is on the wrong screen.** Press Esc in the projector window, drag it to the
right screen, and press F11 (Ctrl+Cmd+F on a Mac). The app remembers that screen.

**The clock stopped.** It pauses when players have to move, when the computer sleeps, and
while you are ending a tournament. Press **Play** to go on.

**Play cannot be pressed.** Someone has no seat yet. They are listed above the tables, on the
**Players** tab.

**The app says that changes are not being saved.** Keep it open: the tournament goes on, but
only in memory. Free up some disk space. The message disappears the next time something is
saved: every second while the clock runs, otherwise with your next action.

**The app or the computer crashed.** Start the app again. The tournament is there as it was
at the last action, paused.

## Where your data is

| System | Folder |
| --- | --- |
| Windows | `%APPDATA%\deal-me-in` |
| macOS | `~/Library/Application Support/deal-me-in` |
| Linux | `~/.config/deal-me-in` |

- `poker_manager.db`: players, structures, tournaments, results and settings. While the app
  runs, there are also files ending in `-wal` and `-shm`. They belong together.
- `photos` and `projector`: images you have added.
- `backups`: copies the app makes by itself, before it converts your data for a new version
  (`before-update-….db`) and before it imports a backup (`pre-import-….dmibak`).

These copies are on the same disk. For a real backup, use **Settings → Export all data** and
keep the file somewhere else.

## The app does not start

It shows a message with the reason and the location of the database.

**The database is damaged** (for example "file is not a database"):

1. Close the app.
2. In the data folder, move `poker_manager.db` and the files `poker_manager.db-wal` and
   `poker_manager.db-shm`, if there are any, to another folder. Do not delete them.
3. Start the app. It begins with demo data.
4. Choose **Settings → Import backup…** and pick your latest backup.

No backup of your own? Look in the `backups` folder, at the dates. It can contain
`pre-import-….dmibak` files, which you import in the same way. Take one from before the problem:
importing a file adds a new one, with the demo data. A `before-update-….db` file is a whole
database from before an update: put it back as described below.

**The data was saved by a newer version:** install that version or a later one. Or go back
to the copy from before the update, which loses everything since then:

1. Close the app.
2. Move the three `poker_manager.db` files to another folder, as above.
3. Copy the right `before-update-….db` from the `backups` folder to the data folder, and
   rename it to `poker_manager.db`.

## Still stuck?

[Open an issue](https://github.com/Yeorle/deal-me-in/issues/new/choose) and say what you did
and what you saw. Do not attach a backup or the database: they contain the names, email
addresses and photos of your players.
