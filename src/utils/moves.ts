import type { SeatMove } from '../../shared/types';

// The moves that nobody has announced yet. Someone else may have read fewer than there are here.
export function withoutMoves(moves: SeatMove[], read: SeatMove[]): SeatMove[] {
    const left = read.map((move) => JSON.stringify(move));
    return moves.filter((move) => {
        const i = left.indexOf(JSON.stringify(move));
        if (i !== -1) left.splice(i, 1);
        return i === -1;
    });
}
