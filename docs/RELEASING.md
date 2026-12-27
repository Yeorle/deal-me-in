# Making a release

A release is a tag such as `v1.2.0`. GitHub builds the installers for it, installs each one,
plays a tournament in it, and prepares a draft. Nothing is public until you publish the draft.

1. **Choose the version.** Change the last number for fixes only (1.1.1), the middle one for
   anything new (1.2.0), and the first one when people have to do something to keep using
   the app (2.0.0).
2. **Open a pull request** that
   - sets the version: `npm version 1.2.0 --no-git-tag-version`
   - adds a section to [CHANGELOG.md](../CHANGELOG.md) with that version and today's date, or
     puts the date in the place of "unreleased". Write it for someone who runs a poker night,
     not for a developer. The heading must be `## 1.2.0 (yyyy-mm-dd)`: the release notes are
     taken from it.
3. **Merge it**, then tag the merged commit:

   ```bash
   git switch main && git pull
   git tag v1.2.0
   git push origin v1.2.0
   ```

4. **Wait for the "Release" workflow** (about 10 minutes, longer when GitHub has few Macs
   available). If a Mac job never starts, run the failed jobs again.
5. **Check the draft** on the [releases page](https://github.com/Yeorle/deal-me-in/releases):
   four installers and the notes. Install the one for your computer over the previous version
   and open an existing tournament.
6. **Publish it.** The website then links to the new version by itself, within a few minutes.

If something is wrong before you publish, delete the tag in both places, or the next attempt
would build the old code again:

```bash
git tag -d v1.2.0
git push --delete origin v1.2.0
```

Fix the problem in a pull request and start again at step 3. The new draft replaces the old one.
Once a release is published, never move its tag: make a new version.

## Good to know

- Pull requests that change `electron-builder.json5` or the release workflow build and try the
  installers too, without a draft.
- `npm run build` builds the installer for your own system in `release/<version>/`.
- The installers are not signed with a paid certificate. [INSTALL.md](./INSTALL.md) tells people
  what to do about the warning. With an Apple or Windows certificate, set `identity` and the
  signing options in `electron-builder.json5` and add the certificate to the workflow's secrets.
- The Mac installer for Intel is built and its signature is checked, but the app in it is not
  started: GitHub's Macs have Apple Silicon.
- From 1.1.0 on, the app refuses data that a newer version has converted. To go back, use the
  copy in the `backups` folder: see [TROUBLESHOOTING.md](./TROUBLESHOOTING.md).
