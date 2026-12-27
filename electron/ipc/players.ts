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
import { deleteMedia, storePhoto } from '../media';
import { tournamentManager } from '../tournament';

// Writes the new photo, if any, and deletes it again if `store` fails or returns false,
// because nothing refers to it then. Null, for no photo anymore, and undefined, for no
// change, are passed on.
function withPhoto(form: PlayerForm, store: (photoPath: string | null | undefined) => boolean): boolean {
    const photoPath = form.photo == null ? form.photo : storePhoto(form.photo);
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
        let id = 0;
        withPhoto(form, (photo_path) => {
            id = addPlayer({ ...form, photo_path });
            return true;
        });
        return id;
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
        tournamentManager.persist(); // the last save can have failed
        const runningTournaments = getRunningTournamentsWithPlayer(id);
        const { name = '' } = tournamentManager.getState();
        if (tournamentManager.hasPlayer(id) && !runningTournaments.includes(name)) runningTournaments.push(name);
        const deleted = runningTournaments.length === 0;
        if (deleted) deletePlayer(id);
        return { deleted, runningTournaments };
    },
} satisfies Partial<Handlers>;
