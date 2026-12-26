import React from 'react';
import { size } from './size';
import { panelStyle, type PanelColors } from './theme';

interface PanelProps {
    colors: PanelColors;
    className: string;
    style: React.CSSProperties;
    children: React.ReactNode;
}

// A raised card on the projector.
const Panel: React.FC<PanelProps> = ({ colors, className, style, children }) => (
    <section
        className={className}
        style={{
            ...panelStyle(colors),
            borderRadius: size(1.7),
            boxShadow: `inset 0 ${size(0.1)} 0 rgb(255 255 255 / 0.14), 0 ${size(1.5)} ${size(3)} ${size(-1.2)} rgb(0 0 0 / 0.6)`,
            ...style,
        }}
    >
        {children}
    </section>
);

export default Panel;
