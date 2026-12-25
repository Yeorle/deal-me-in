import type { Handlers } from '.';
import {
    closeProjector,
    isProjectorOpen,
    openProjector,
    openStructureEditor,
    setEditorHasUnsavedChanges,
} from '../windows';

export const windowHandlers = {
    openProjector,
    closeProjector,
    isProjectorOpen,
    openStructureEditor,
    setEditorHasUnsavedChanges,
} satisfies Partial<Handlers>;
