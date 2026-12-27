import type { TournamentState } from '../../shared/types';

type Players = Pick<TournamentState, 'tables' | 'unassignedPlayers' | 'bustedPlayers'>;

// Everyone who entered, whether they still play or not.
export const playerIdsOf = ({ tables, unassignedPlayers, bustedPlayers }: Players): Set<number> => {
    const seated = tables.flatMap((table) => table.seats.flatMap((seat) => seat.player ?? []));
    return new Set([...seated, ...unassignedPlayers, ...bustedPlayers].map((player) => player.id));
};
