# Contributing

Problem reports, ideas, translations and code are all welcome. For anything larger than a small
fix, please open an issue first, so we can agree on it before you spend your time.

## Setting up

You need [Node.js](https://nodejs.org/) 22.12 or later.

```bash
npm install
npm run dev
```

The app opens with its own data folder, `deal-me-in-dev`, so it never touches the data of an
installed copy. To work with real data, export a backup there and import it here.

## Before a pull request

```bash
npm run format       # fixes the formatting
npm run check        # formatting, lint, types, unit tests and build: the same as on GitHub
npm run test:smoke   # plays tournaments in the built app; run the check first
```

- **Say what changes for the person who uses the app**, and what you tested. If they will notice
  it, add a line to [CHANGELOG.md](./CHANGELOG.md).
- **Add a test when you change a rule.** The engine (`electron/tournament/`) decides places and
  money, so a mistake there is the expensive kind.
- **Write texts in both languages.** If you do not speak one of them, say so in the pull request.
- Commit messages and pull request titles start with `feat:`, `fix:`, `docs:`, `refactor:`,
  `test:` or `chore:`.

GitHub also packages the app for Linux, Windows and macOS and plays a tournament in each.

## Finding your way

| To | Read |
| --- | --- |
| understand how the app works | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) |
| know why it is built that way | [docs/DECISIONS.md](./docs/DECISIONS.md) |
| know the rules that are easy to break | [CLAUDE.md](./CLAUDE.md), written for AI assistants and just as useful for people |
| follow a checklist for a common change | [.claude/skills/](./.claude/skills) |
| make a release | [docs/RELEASING.md](./docs/RELEASING.md) |

Two things to know before your first change:

- **The main process owns the tournament.** The pages show what it sends and ask it to do things.
  They never keep a copy.
- **`electron/` and `src/` share no code** except through `shared/`: one has no browser, the other
  no Node.

By contributing you agree that your work is published under the [license of Deal me in](./LICENSE),
and that the owner of the project may also publish it under other terms later.
