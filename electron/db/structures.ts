import { getDB } from './connection';
import type { NewStructure, Structure } from '../../shared/types';

const COLUMNS = 'id, name, starting_chips, data';

export function getStructures(): Structure[] {
    return getDB().prepare<[], Structure>(`SELECT ${COLUMNS} FROM Structures ORDER BY id`).all();
}

export function getStructure(id: number): Structure | undefined {
    return getDB().prepare<[number], Structure>(`SELECT ${COLUMNS} FROM Structures WHERE id = ?`).get(id);
}

export function saveStructure({ name, starting_chips, data }: NewStructure): number {
    const { lastInsertRowid } = getDB()
        .prepare('INSERT INTO Structures (name, starting_chips, data) VALUES (@name, @starting_chips, @data)')
        .run({ name, starting_chips, data });
    return Number(lastInsertRowid);
}

// Returns false when the structure no longer exists.
export function updateStructure({ id, name, starting_chips, data }: Structure): boolean {
    const { changes } = getDB()
        .prepare('UPDATE Structures SET name = @name, starting_chips = @starting_chips, data = @data WHERE id = @id')
        .run({ id, name, starting_chips, data });
    return changes > 0;
}

// Past tournaments keep the structure's name, and their levels are part of their state,
// so only the reference has to go (the column has no foreign key).
export function deleteStructure(id: number) {
    const db = getDB();
    db.transaction(() => {
        db.prepare('UPDATE Tournaments SET structure_id = NULL WHERE structure_id = ?').run(id);
        db.prepare('DELETE FROM Structures WHERE id = ?').run(id);
    })();
}
