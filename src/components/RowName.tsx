import React from 'react';

interface RowNameProps {
    // The full name, for when it is cut off.
    title: string | null;
    // Shown below the name.
    note?: React.ReactNode;
    children: React.ReactNode;
}

// The name in a table row. It takes the room that the other columns leave, down to a minimum,
// so a long name never pushes them out of sight. Put it in a flex box in a `w-full` cell.
const RowName: React.FC<RowNameProps> = ({ title, note, children }) => (
    <div className="w-0 min-w-28 flex-1">
        {/* The padding leaves room for the focus ring. */}
        <div className="-m-1 truncate p-1" title={title ?? undefined}>
            {children}
        </div>
        {note && <div className="text-xs text-ink-muted [overflow-wrap:anywhere]">{note}</div>}
    </div>
);

export default RowName;
