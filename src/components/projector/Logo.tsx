import React from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { DEFAULT_LOGO, mediaUrl } from '../../utils/media';
import { size } from './size';

// The operator's logo, or else the one of the app. A wide one gets the width of the column.
const Logo: React.FC<{ theme: ProjectorTheme; height: number; className?: string }> = ({
    theme,
    height,
    className = '',
}) => (
    <img
        src={theme.logoPath ? mediaUrl(theme.logoPath) : DEFAULT_LOGO}
        alt=""
        className={`max-w-full object-contain ${className}`}
        style={{ height: size(height) }}
    />
);

export default Logo;
