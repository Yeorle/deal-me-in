import React from 'react';
import { size } from './size';

interface FigureProps {
    label: string;
    labelSize?: number;
    valueSize: number;
    children: React.ReactNode;
}

// A small heading with a large value under it.
const Figure: React.FC<FigureProps> = ({ label, labelSize, valueSize, children }) => (
    <div>
        <Label fontSize={labelSize}>{label}</Label>
        <div className="whitespace-nowrap leading-[1.1] tracking-tight" style={{ fontSize: size(valueSize) }}>
            {children}
        </div>
    </div>
);

export const Label: React.FC<{ fontSize?: number; children: React.ReactNode }> = ({ fontSize = 1.7, children }) => (
    <div className="font-medium leading-tight text-[color:var(--proj-soft)]" style={{ fontSize: size(fontSize) }}>
        {children}
    </div>
);

export default Figure;
