import type { Handlers } from '.';
import {
    closeProjector,
    getProjectorView,
    openProjector,
    openStructureEditor,
    setEditorHasUnsavedChanges,
    setProjectorView,
} from '../windows';

export const windowHandlers = {
    openProjector,
    closeProjector,
    getProjectorView,
    setProjectorView(view) {
        if (view !== 'clock' && view !== 'seats') throw new Error('Invalid view');
        setProjectorView(view);
    },
    openStructureEditor,
    setEditorHasUnsavedChanges,
} satisfies Partial<Handlers>;
