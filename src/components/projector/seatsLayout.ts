// How the tables are arranged on the projector: as large as they can be. All lengths are
// multiples of the unit in size.ts, and everything inside a table is a multiple of its font size.

export const TABLES_GAP = 1.4;
export const LINE = 1.28;
export const TITLE_LINE = 1.45;
export const TABLE_PADDING = 0.55;
// Before the name, for the number of the seat.
export const SEAT_WIDTH = 1.5;

const MAX_FONT = 3.4; // a small tournament need not fill the screen
// About how wide a name is, as a multiple of its font size. widthOf() in size.ts is for what must
// never be too wide, and would make every name small.
export const nameWidthOf = (name: string) =>
    [...name].reduce(
        (sum, char) =>
            sum +
            (/[iljtfrI\s.,'-]/.test(char) ? 0.34 : /[mwMW]/.test(char) ? 0.88 : /\p{Lu}/u.test(char) ? 0.7 : 0.58),
        0,
    );

// Room for most names. Longer ones get smaller letters, down to this part, and are then cut off.
const NAME_WIDTH = nameWidthOf('Christophe Blanc');
export const SMALLEST_NAME = 0.7;

export interface SeatsLayout {
    columns: number;
    fontSize: number;
    nameWidth: number; // in the width of a table
}

// `players` is how many sit at each table.
export function layOutTables(players: number[], width: number, height: number): SeatsLayout {
    let best: SeatsLayout = { columns: 1, fontSize: 0, nameWidth: 0 };
    for (let columns = 1; columns <= Math.max(1, players.length); columns++) {
        const tableWidth = (width - (columns - 1) * TABLES_GAP) / columns;
        const inside = SEAT_WIDTH + 2 * TABLE_PADDING;
        // Tables next to each other are as high as the one with the most players.
        let lines = 0;
        let rows = 0;
        for (let i = 0; i < players.length; i += columns) {
            lines += TITLE_LINE + LINE * Math.max(...players.slice(i, i + columns)) + 2 * TABLE_PADDING;
            rows++;
        }
        const fontSize = Math.min(
            MAX_FONT,
            tableWidth / (NAME_WIDTH + inside),
            (height - (rows - 1) * TABLES_GAP) / lines,
        );
        if (fontSize > best.fontSize) best = { columns, fontSize, nameWidth: tableWidth - inside * fontSize };
    }
    return best;
}
