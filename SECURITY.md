# Security

Only the latest version gets fixes.

If you find a security problem, please do not open a public issue. Use
[a private report](https://github.com/Yeorle/deal-me-in/security/advisories/new) instead, with
the version of the app and the steps to reproduce it.

Good to know when judging a problem:

- The app works offline and has no accounts. Its data stays in one folder on the computer.
- For [controlling it from a phone](./USER_GUIDE.md#using-a-phone), the app listens in the local
  network, but only after the operator asks for the code. The page for the phone comes over plain
  http, because a computer at home cannot have a certificate. Everything after that is encrypted
  with a key from the code. Someone who changes that page on its way to the phone is a known limit.
- Backups and the database are not encrypted. They contain the names, email addresses and photos
  of the players.
- A backup file can come from someone else, so importing one must never do more than replace the
  app's own data.
