import type { Handlers } from '.';
import type { PlayerForm } from '../../shared/types';
import {
    addPlayer,
    deletePlayer,
    getPlayerProfile,
    getPlayers,
    getRunningTournamentsWithPlayer,
    updatePlayer,
} from '../db';
import { deleteMedia, importMedia } from '../media';
import { tournamentManager } from '../tournament';

// Copies the newly picked photo, if any, and removes the copy again if `store` fails or
// returns false, because nothing refers to it then.
function withPhoto(form: PlayerForm, store: (photoPath: string | undefined) => boolean): boolean {
    const photoPath = form.photoPath ? importMedia(form.photoPath, 'photos') : undefined;
    let stored = false;
    try {
        stored = store(photoPath);
    } finally {
        if (!stored) deleteMedia(photoPath);
    }
    return stored;
}

export const playerHandlers = {
    getPlayers,
    getPlayerProfile,

    addPlayer(form) {
        withPhoto(form, (photo_path) => {
            addPlayer({ ...form, photo_path });
            return true;
        });
    },

    updatePlayer(id, form) {
        const exists = withPhoto(form, (photo_path) => {
            if (!updatePlayer(id, { ...form, photo_path })) return false;
            // The tournament that is loaded holds its own copy of the player.
            tournamentManager.updatePlayerInfo(id, { name: form.name, nickname: form.nickname || null, photo_path });
            return true;
        });
        if (!exists) throw new Error('This player no longer exists');
    },

    deletePlayer(id) {
        const runningTournaments = getRunningTournamentsWithPlayer(id);
        const deleted = runningTournaments.length === 0;
        if (deleted) deletePlayer(id);
        return { deleted, runningTournaments };
    },
} satisfies Partial<Handlers>;
