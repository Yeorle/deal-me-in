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

## Rebuys are a list, not a counter

Each one is written down with its price and its chips. With a counter, a price that is corrected in
the middle of the night would change what everyone paid before. The list also makes the totals
easy to check.

## Limits by level are reminders

Late registration, rebuys and add-ons end with a level the operator chose, and the app says so. It
does not refuse anyone after it: the operator may have forgotten to enter a player who sat down in time, or make
an exception. An app that knows better than the person running the night leads to wrong results,
because people find a way around it. The break after the last level still counts, since that is
when people register.

## Undoing an elimination does not turn back the clock

The time was played, whoever was out. So undo brings back the players and leaves the clock alone,
and only undoing a change of the clock changes the clock. It lands where the clock would be
without the mistake, not where it was: a level skipped by accident is often noticed late. There
is no redo, so the app asks first and says what it will take back.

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

## Player photos are stored small, but old ones are left alone

A photo of a phone is 4 MB and takes 50 MB of memory to show, for a circle of 72 px. New photos
are made small. Those stored by older versions are not converted: the app has the only copy of
some of them, and a mistake would damage it for good. Choosing the photo again makes it small.

## A backup is JSON in a zip file, not a copy of the database

The database contains full paths to photos, which are wrong on another computer. In JSON they are
easy to rewrite, columns that are missing in an old backup get a default, and people can look
inside. An import replaces everything: merging two sets of players and results has no right
answer in many cases.

## A damaged database is looked for at every start, and never opened

SQLite only notices a damaged page when it reads it, which can be weeks later or in the middle of
a night. Checking everything takes some milliseconds. Often only the state of an old tournament is
damaged, which nobody needs, and then an old copy would lose more than the damage did. But opening
the file as it is does not work either: updates, exports, imports and deletions fail as soon as
they come across the damage. So the app copies everything it can read to a new database, says what
is missing, and keeps the damaged file.

## After an import the windows reload, the app does not restart

`app.relaunch()` does nothing in an AppImage, and in development it ends the server.

## Amounts are typed as text

A number field ignores the comma on an English system: 7,50 became 750. Something unclear, such
as 1,000, is refused instead of guessed.

## The clock always has the same colours

Orange, yellow and blue mean something: last minute, paused, break. That only works if they are
the same on both screens and for every tournament. An accent colour can be reddish or grey, and
could not be told apart from them. The operator's design counts for everything else on the
projector, and while nothing asks for attention, for the clock too. The state is also written
out, for people who do not see the difference.

## The panels on the projector take their colours from the operator's design

The clock and the prizes lie on a panel. A colour of its own would clash with some designs, and a
setting for it would let people choose something unreadable. So the panel is the background colour
moved a little towards the text, or away from it where the text would become hard to read. Over an
image, it is a dark or light layer, as transparent as the text allows.

## Only what the operator chose for the projector is stored

Until 1.3, one change stored all values of the design. The colours then stayed as they were,
whatever the accent colour, and nobody could go back. Now a missing value means "like the app", so
resetting is deleting. Those versions left designs behind in which nobody can tell a choice from
a default. If they have both default colours, they count as not chosen.

## `moss` is translated when it is read, not in the database

Pine replaced moss in 1.2. A migration would change the database once, but older backups can
bring moss back at any time. Reading it as pine covers both in one line.

## Only the seconds have a fixed width

DM Sans, our font, has no figures of equal width: a 1 is half as wide as a 0, so a time would move
every second, and `tabular-nums` does nothing. A fixed width for each digit leaves gaps around
every 1. So the two digits of the seconds share one box that is wide enough for any of them
(`src/ui/Digits.tsx`): they look natural, and everything before them stays where it is.

## The phone is another window, over plain http

The state lives in the main process, so a phone only has to show it and ask for changes, like the
windows. A page in the browser of the phone needs no app store and works on every phone. For a page,
the computer must be a server, and browsers show a full-page warning for https without a real
certificate, which an address such as 192.168.1.20 cannot have. So it is http, and what matters is
encrypted by ourselves: the QR code holds a secret, which goes from screen to camera and never over
the network. What is left is someone who changes the page on its way to the phone. For a poker night
that is acceptable, with the undo button and a hotspot as the way out.

Plain http also means that browsers withhold some things: their own encryption, so the page brings a
library, and keeping the screen on, so the phone locks and has to come back quickly.

Phones get a short list of requests, not all of them. Nothing they can do is final: results,
deletions, settings and backups need the computer.

## The license does not allow selling the app

It was the MIT License before 1.3.2, which allows everything. The app is a gift to people who host
poker nights, and nobody else should make a product of it. The PolyForm Noncommercial License says
that in terms lawyers wrote for software. On its own it would leave clubs and bars in doubt, and
they are people the app is for, so an additional permission names them. The price is that this is
not open source anymore as most people define it, so do not call it that. A strict license can be
relaxed later, and not the other way round.

## The installers are not signed

Certificates cost money every year. People see a warning the first time they open a version, and
[INSTALL.md](./INSTALL.md) tells them what to do.
