import { getDB } from './connection';

export function getSettings(): Record<string, string> {
    const rows = getDB().prepare<[], { key: string; value: string }>('SELECT key, value FROM Settings').all();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function setSetting(key: string, value: string) {
    getDB()
        .prepare(
            'INSERT INTO Settings (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run({ key, value });
}
