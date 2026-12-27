import React from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { size } from './size';
import { logoOf } from './theme';

// The operator's logo, or else the one of the app. A wide one gets the width of the column.
const Logo: React.FC<{ theme: ProjectorTheme; height: number; className?: string }> = ({
    theme,
    height,
    className = '',
}) => (
    <img
        src={logoOf(theme)}
        alt=""
        className={`max-w-full object-contain ${className}`}
        style={{ height: size(height) }}
    />
);

export default Logo;
