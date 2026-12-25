---
name: change-db-schema
description: Use when adding or changing a SQLite column or table in electron/db.ts. A column that is missing from the backup code is lost in every export, including the automatic safety backup, without any error.
---

# Changing the database schema

A new column has to be added in all of these places:

1. **`electron/db.ts`, `initDB()`**: the `CREATE TABLE` body, which only new databases use.
2. **`electron/db.ts`, `migrateSchema()`**: an `ALTER TABLE ... ADD COLUMN` guarded by `hasColumn`, for existing databases. SQLite cannot change existing constraints this way. Create an index on a new column *after* `migrateSchema()` has run, or existing databases will fail to open.
3. **`electron/db.ts`, export and import**: the `*ExportRow` type, the `SELECT` in `getAllRowsForExport()` and the `INSERT` in `replaceAllData()`.
4. **`electron/backup.ts`, `validateDump()`**: read the column, with a default for backups made before it existed. Older backups must always import.
5. **The queries and types that use it** (`src/types.d.ts` for the renderer).

A new table also needs its place in the delete and insert order of `replaceAllData()` (children are deleted first and inserted last), and in `DataDumpRows` and `validateDump()`. If an older app could not read the new backup correctly, raise `BACKUP_FORMAT_VERSION`.

If the column holds a file path, `relativizeDump()` and `absolutizeDump()` must rewrite it. If it holds personal data, `deletePlayer()` must erase it.

## Verify

`tests/db.test.ts` runs against real SQLite. "exports every table and column in the schema" fails when step 3 is missed. Add a test for the new column that covers migration from an old database and a backup round trip.

```bash
npm run check
npx vite build && npm run test:smoke
```
