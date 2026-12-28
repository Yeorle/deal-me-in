# Deal me in

Run a live poker tournament from your computer: blind timer, seating, eliminations, prizes, and
a full-screen display for the room. Free, works offline, and keeps your data on your computer.

![The control panel during a tournament](./docs/images/control-panel.png)

![The projector display](./docs/images/projector.png)

## Get it

Download it for Windows, macOS or Linux from the [website](https://yeorle.github.io/deal-me-in/) or the
[releases page](https://github.com/Yeorle/deal-me-in/releases/latest), and see
[how to install it](./docs/INSTALL.md). Then follow the [user guide](./USER_GUIDE.md) through
your first tournament.

## What it does

- **Blind timer** with levels and breaks from reusable structures.
- **Seating:** draws the seats, keeps tables even, closes tables as players go out, and tells
  you who has to move.
- **Rebuys, add-ons and late players**, with what everyone paid and won.
- **Undo** for the mistakes of a long night, seat changes included.
- **Your phone as a remote:** scan a code and run the clock and the players from anywhere in the
  room, over your own Wi-Fi. No app to install.
- **Projector display** for a second screen: time left, blinds, next break, players, average
  stack and prizes, or who sits where. Choose the colours, background and logo.
- **Prizes and results:** entry fees, payouts per place, final standings, and a history with
  statistics for every player.
- **Safe on the night:** every action is saved at once. After a crash or a flat battery, the
  tournament is there again, paused.
- **Several tournaments** can be open; one clock runs at a time.
- **Backups:** everything in one file, to keep or to move to another computer.
- **English and French**, and amounts in EUR, USD, GBP or CHF.

## Help

- [User guide](./USER_GUIDE.md) and [troubleshooting](./docs/TROUBLESHOOTING.md)
- [What changed in each version](./CHANGELOG.md)
- [Report a problem or suggest something](https://github.com/Yeorle/deal-me-in/issues/new/choose)

## Development

You need [Node.js](https://nodejs.org/) 22.12 or later.

```bash
npm install
npm run dev
```

The app is written in TypeScript with Electron, React and SQLite. Start with
[CONTRIBUTING.md](./CONTRIBUTING.md); [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) explains how
it works.

## License

Deal me in is free for everything that is not commercial: use it, change it and share it. You may
also run your poker nights with it in a club or a bar, even if you earn money with the event. Any
other commercial use is not allowed, above all selling the app, a changed version of it, or access
to it.

The exact terms are the [PolyForm Noncommercial License with an additional permission](./LICENSE).
Everything before version 1.3.2 was published under the MIT License. The sounds, the font and the libraries
in the app have their own terms: see [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
