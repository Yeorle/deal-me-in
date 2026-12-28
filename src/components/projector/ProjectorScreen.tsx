import React from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { UNIT } from './size';
import { backgroundOf, softTextOf, textEffectsOf } from './theme';

interface ProjectorScreenProps {
    theme: ProjectorTheme;
    children: React.ReactNode;
}

// The operator's design around what is on the projector. It fills its parent: the whole window,
// or a preview.
const ProjectorScreen: React.FC<ProjectorScreenProps> = ({ theme, children }) => (
    <div
        data-projector
        className="h-full w-full overflow-hidden forced-color-adjust-none"
        style={{ containerType: 'size' }}
    >
        <div
            className="h-full font-semibold"
            style={{
                ['--u' as string]: UNIT,
                ['--proj-soft' as string]: softTextOf(theme),
                background: backgroundOf(theme),
                color: theme.textColor,
                ...textEffectsOf(theme),
            }}
        >
            {children}
        </div>
    </div>
);

export default ProjectorScreen;
