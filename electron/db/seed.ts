import type { Database } from 'better-sqlite3';

const PLAYERS = [
    ['Daniel Negreanu', 'Kid Poker', 'daniel@example.com'],
    ['Phil Ivey', 'The Tiger Woods of Poker', 'phil.i@example.com'],
    ['Doyle Brunson', 'Texas Dolly', 'doyle@example.com'],
    ['Phil Hellmuth', 'The Poker Brat', 'phil.h@example.com'],
    ['Erik Seidel', 'Sly', 'erik@example.com'],
    ['Chris Moneymaker', 'Money', 'chris@example.com'],
    ['Vanessa Selbst', 'V', 'vanessa@example.com'],
    ['Tom Dwan', 'durrrr', 'tom@example.com'],
    ['Dan Smith', 'Cowboy', 'dan@example.com'],
    ['Fedor Holz', 'CrownUpGuy', 'fedor@example.com'],
];

// Durations in minutes, as in every stored structure.
const LEVELS = [
    { smallBlind: 100, bigBlind: 200, ante: 0, duration: 15 },
    { smallBlind: 200, bigBlind: 400, ante: 0, duration: 15 },
    { smallBlind: 300, bigBlind: 600, ante: 0, duration: 15 },
    { smallBlind: 400, bigBlind: 800, ante: 0, duration: 15 },
    { smallBlind: 500, bigBlind: 1000, ante: 100, duration: 15 },
    { smallBlind: 600, bigBlind: 1200, ante: 200, duration: 15 },
];

// Something to try the app with on the very first launch.
export function seedDemoData(db: Database) {
    db.transaction(() => {
        const insertPlayer = db.prepare('INSERT INTO Players (name, nickname, email) VALUES (?, ?, ?)');
        for (const player of PLAYERS) insertPlayer.run(player);
        const insertStructure = db.prepare('INSERT INTO Structures (name, starting_chips, data) VALUES (?, ?, ?)');
        insertStructure.run('Standard Turbo', 10000, JSON.stringify(LEVELS));
        insertStructure.run('Deep Stack', 25000, JSON.stringify(LEVELS));
    })();
}
