import React from 'react';

export interface Column {
    label: string;
    align?: 'left' | 'center' | 'right';
    className?: string; // for its width
}

interface TableProps {
    columns: Column[];
    // Shown instead of the table when there are no rows.
    empty?: string;
    // In a dialog, which is a card already.
    isFlat?: boolean;
    // Lower rows, for long lists.
    isDense?: boolean;
    children: React.ReactNode[];
}

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

// A table in a frame. It scrolls sideways in a narrow window instead of hiding columns.
const Table: React.FC<TableProps> = ({ columns, empty, isFlat, isDense, children }) => {
    if (children.length === 0 && empty) {
        return <p className="rounded-lg bg-surface-well px-6 py-12 text-center text-sm shadow-well">{empty}</p>;
    }
    return (
        <div className={`overflow-x-auto ${isFlat ? '' : 'rounded-lg bg-surface shadow-card'}`}>
            <table className={`w-full text-sm [&_td]:px-4 ${isDense ? '[&_td]:py-2' : '[&_td]:py-3'}`}>
                <thead className="border-b border-line-strong text-xs text-ink-muted">
                    <tr>
                        {columns.map((column, i) => (
                            <th
                                key={i}
                                scope="col"
                                className={`px-4 py-2.5 font-semibold ${ALIGN[column.align ?? 'left']} ${column.className ?? ''}`}
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">{children}</tbody>
            </table>
        </div>
    );
};

export default Table;
