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
    children: React.ReactNode[];
}

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

// A table in a frame. It scrolls sideways in a narrow window instead of hiding columns.
const Table: React.FC<TableProps> = ({ columns, empty, children }) => (
    <div className="overflow-x-auto rounded border border-line bg-surface">
        {children.length === 0 && empty ? (
            <p className="px-6 py-12 text-center text-sm text-ink-muted">{empty}</p>
        ) : (
            <table className="w-full text-sm [&_td]:px-4 [&_td]:py-2.5">
                <thead className="border-b border-line bg-surface-raised text-micro uppercase text-ink-muted">
                    <tr>
                        {columns.map((column, i) => (
                            <th
                                key={i}
                                scope="col"
                                className={`px-4 py-2.5 font-medium ${ALIGN[column.align ?? 'left']} ${column.className ?? ''}`}
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">{children}</tbody>
            </table>
        )}
    </div>
);

export default Table;
