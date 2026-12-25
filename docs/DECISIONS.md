# Decisions

Why some things are the way they are. If you want to change one of these, this is what to weigh
up again.

## The main process owns the tournament

Several windows show the same tournament, and a window can be closed, reloaded or crash in the
middle of a night. So the state lives in the main process, which sends all of it to every window
after each change. Windows keep nothing. Sending everything costs about 2 ms a second.

## The rules know nothing of Electron or the database

They change one plain object. That makes them easy to test, also with thousands of random
tournaments, and it makes features such as undo a matter of keeping a copy of that object.

## The state is stored as JSON, and read with suspicion

A tournament is saved after every action and every second. One column of JSON is simple and fast
enough, and a new field needs no migration. The price is that rows from any version must be read,
so every field is checked and has a default.

## Results have their own table

When a tournament ends, places, prizes and playing times are written to `TournamentResults`. The
history reads only that, never the JSON, so old results do not change when the engine does.

## A tournament keeps its own entry fee, currency and structure name

They are copied when it is created. Changing the settings or deleting a structure must not
change what happened in the past.

## Deleting a player keeps an empty row

Their name, email address and photo are removed everywhere. The row stays, so that the places and
prizes of the others stay right. They appear as `???`.

## A backup is JSON in a zip file, not a copy of the database

The database contains full paths to photos, which are wrong on another computer. In JSON they are
easy to rewrite, columns that are missing in an old backup get a default, and people can look
inside. An import replaces everything: merging two sets of players and results has no right
answer in many cases.

## After an import the windows reload, the app does not restart

`app.relaunch()` does nothing in an AppImage, and in development it ends the server.

## Amounts are typed as text

A number field ignores the comma on an English system: 7,50 became 750. Something unclear, such
as 1,000, is refused instead of guessed.

## The installers are not signed

Certificates cost money every year. People see a warning the first time they open a version, and
[INSTALL.md](./INSTALL.md) tells them what to do.
