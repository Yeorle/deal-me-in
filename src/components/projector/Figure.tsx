import React from 'react';
import { size } from './size';

interface FigureProps {
    label: string;
    labelSize?: number;
    valueSize?: number;
    isMuted?: boolean;
    children: React.ReactNode;
}

// A small heading with a large value under it.
const Figure: React.FC<FigureProps> = ({ label, labelSize = 1.5, valueSize = 4, isMuted, children }) => (
    <div className="flex flex-col items-center">
        <Label fontSize={labelSize}>{label}</Label>
        <div
            className={`leading-none tabular ${isMuted ? 'text-[color:var(--proj-ink-muted)]' : ''}`}
            style={{ fontSize: size(valueSize) }}
        >
            {children}
        </div>
    </div>
);

export const Label: React.FC<{ fontSize: number; children: React.ReactNode }> = ({ fontSize, children }) => (
    <div
        className="uppercase tracking-[0.25em] text-[color:var(--proj-ink-muted)]"
        style={{ fontSize: size(fontSize), marginBottom: size(0.4) }}
    >
        {children}
    </div>
);

export default Figure;
