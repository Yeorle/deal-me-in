---
name: change-db-schema
description: Use when adding or changing a SQLite column or table in electron/db/. A column that is missing from the backup code is lost in every export, including the automatic safety backup, without any error.
---

# Changing the database schema

A new column has to be added in all of these places:

1. **`electron/db/migrations.ts`**: a new function at the end of `MIGRATIONS`. New databases run every migration too, so there is no separate `CREATE TABLE` to update. Never edit or reorder released migrations. Rebuilding a table that others refer to needs `foreign_keys` off, which cannot be changed inside the transaction: adding columns is much simpler.
2. **`electron/db/dump.ts`**: the `*ExportRow` type, the `SELECT` in `getAllRowsForExport()` and the `INSERT` in `replaceAllData()`.
3. **The queries that use it**, in the file for its topic, and `shared/types.ts` if the renderer sees it.
4. **`electron/backup.ts`, `validateDump()`**: read the column, with a default for backups made before it existed. Older backups must always import.

A new table also needs its place in the delete and insert order of `replaceAllData()` (children are deleted first and inserted last), and in `DataDumpRows` and `validateDump()`. **Do not add it to the list of tables that `validateDump()` requires**: older backups do not have it and would be refused. Treat a missing table as empty. If an older app could not read the new backup correctly, raise `BACKUP_FORMAT_VERSION`.

Migrations do not run on imported rows. If one repairs or removes data, do the same in `replaceAllData()`, as `removeEmails()` does.

If the column holds a file path, `relativizeDump()` and `absolutizeDump()` must rewrite it. If it holds personal data, `deletePlayer()` must erase it.

## Verify

`tests/db.test.ts` runs against real SQLite. "exports every table and column in the schema" fails when step 2 is missed. Add a test for the new column that covers migration from an old database and a backup round trip.

```bash
npm run check
npx vite build && npm run test:smoke
```
