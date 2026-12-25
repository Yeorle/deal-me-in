import React from 'react';
import { DEFAULT_AVATAR, mediaUrl } from '../utils/media';

interface AvatarProps {
    // The path of a stored photo, or the address of one that was just picked.
    photoPath?: string | null;
    url?: string | null;
    className?: string; // its size
}

// Decorative: the name is always next to it.
const Avatar: React.FC<AvatarProps> = ({ photoPath, url, className = 'w-8 h-8' }) => (
    <img
        src={url ?? (photoPath ? mediaUrl(photoPath) : DEFAULT_AVATAR)}
        onError={(e) => {
            e.currentTarget.src = DEFAULT_AVATAR;
        }}
        alt=""
        className={`shrink-0 rounded-full border border-line object-cover ${className}`}
    />
);

export default Avatar;
