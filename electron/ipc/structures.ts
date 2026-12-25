import type { Handlers } from '.';
import { deleteStructure, getStructure, getStructures, saveStructure, updateStructure } from '../db';
import { broadcast } from '../windows';

// The editor has its own window, so every change is announced for the list to refresh.
export const structureHandlers = {
    getStructures,
    getStructure,

    saveStructure(structure) {
        const id = saveStructure(structure);
        broadcast('onStructuresUpdate');
        return id;
    },

    updateStructure(structure) {
        const exists = updateStructure(structure);
        broadcast('onStructuresUpdate');
        return exists;
    },

    deleteStructure(id) {
        deleteStructure(id);
        broadcast('onStructuresUpdate');
    },
} satisfies Partial<Handlers>;
