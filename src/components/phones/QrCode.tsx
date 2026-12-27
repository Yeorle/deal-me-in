import React, { useMemo } from 'react';
import { encode } from 'uqr';

const BORDER = 4; // the least a camera needs, whatever is around it

// Always dark on white, which every camera can read.
const QrCode: React.FC<{ text: string; label: string }> = ({ text, label }) => {
    const { size, path } = useMemo(() => {
        const { size, data } = encode(text, { ecc: 'M', border: BORDER });
        const path = data.flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : ''))).join('');
        return { size, path };
    }, [text]);
    return (
        <svg
            role="img"
            aria-label={label}
            viewBox={`0 0 ${size} ${size}`}
            shapeRendering="crispEdges"
            className="block w-full rounded-lg shadow-raised forced-color-adjust-none"
        >
            <path d={`M0 0h${size}v${size}H0z`} fill="#ffffff" />
            <path d={path} fill="#000000" />
        </svg>
    );
};

export default QrCode;
