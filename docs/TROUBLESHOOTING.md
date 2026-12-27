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

**The phone cannot open the page, or it loads forever.**

- The phone and the computer have to be on the same network. Switch off mobile data on the phone
  if it prefers that.
- The computer must let the phone in. If Windows asked and you said no, open **Allow an app through
  Windows Firewall** and tick both boxes for Deal me in. On a Mac, look in **System Settings →
  Network → Firewall**. On Linux, allow TCP port 4717, for example with `sudo ufw allow 4717/tcp`.
  If the app says another port in the window with the code, use that one.
- Guest networks often keep devices apart. Connect the computer to the hotspot of the phone.
- The computer is in several networks, for example with a VPN: choose the one of the phone below
  the code.
- An iPhone says that the connection is not secure: the page comes from your computer, which cannot
  have a certificate. Continue, or switch off **Settings → Apps → Safari → Not Secure Connection
  Warning** for the evening.

**The phone asks for a code again.** The app was closed, someone disconnected the phone, or another
phone was faster with the same code. Click the phone at the top of the control panel and scan the
new one.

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

**The database is damaged.** The app says so when it starts, and asks what to do. Nothing is
deleted: the damaged file stays in the data folder, as `poker_manager-damaged-….db`.

- **Keep what can be read** goes on with everything the app can still read. The message says what
  is missing, which is often nothing you need. The button is only there when enough is left.
- **Go back to …** uses a copy from the `backups` folder. The message lists the newest ones, with
  what is in them. Players and tournaments added after that date are missing.
- **Another backup…** lets you choose any file: a backup of your own (`.dmibak`) or one of the
  copies in the `backups` folder. If it cannot be used, you can try another one.
- **Start without data** begins with an empty app. You can still import a backup later.

If damage turns up while the app runs, for example when you export your data, close the app and
start it again.

If the app cannot move the damaged file, another program is using it. Close that program, or
restart the computer. You can also do it by hand: close the app, move `poker_manager.db` and the
files ending in `-wal` and `-shm` to another folder, start the app, and import your backup in
**Settings**.

**The data was saved by a newer version:** install that version or a later one. Or go back
to the copy from before the update, which loses everything since then:

1. Close the app.
2. Move `poker_manager.db` and the files ending in `-wal` and `-shm` to another folder.
3. Copy the right `before-update-….db` from the `backups` folder to the data folder, and
   rename it to `poker_manager.db`.

## Still stuck?

[Open an issue](https://github.com/Yeorle/deal-me-in/issues/new/choose) and say what you did
and what you saw. Do not attach a backup or the database: they contain the names, email
addresses and photos of your players.
