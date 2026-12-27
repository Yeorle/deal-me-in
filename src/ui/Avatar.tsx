import React, { useState } from 'react';
import { DEFAULT_AVATAR, mediaUrl } from '../utils/media';
import { initials } from '../utils/initials';

interface AvatarProps {
    // Its initials stand in for a photo. Without a name, for a deleted player, a silhouette does.
    name?: string | null;
    // The path of a stored photo, or the address of one that was just picked.
    photoPath?: string | null;
    url?: string | null;
    className?: string; // its size, and that of the initials
}

// Decorative: the name is always next to it.
const Avatar: React.FC<AvatarProps> = ({ name, photoPath, url, className = 'h-8 w-8 text-xs' }) => {
    const [missing, setMissing] = useState<string | null>(null); // a photo that is not there anymore
    const photo = url ?? (photoPath ? mediaUrl(photoPath) : null);
    const shape = `shrink-0 rounded-full ${className}`;

    if (name && (!photo || photo === missing)) {
        return (
            <span
                aria-hidden
                className={`flex items-center justify-center bg-accent-100 font-bold text-accent-700 ${shape}`}
            >
                {initials(name)}
            </span>
        );
    }
    return (
        <img
            src={photo && photo !== missing ? photo : DEFAULT_AVATAR}
            onError={() => setMissing(photo)}
            alt=""
            // Photos from before 1.2.1 are as large as they came: only read those in view.
            loading="lazy"
            className={`object-cover ${shape}`}
        />
    );
};

export default Avatar;
