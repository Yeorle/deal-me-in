import React from 'react';
import Avatar from '../ui/Avatar';

interface RecordPanelProps {
    // Whose panel it is. Leave it out for a tournament without a winner.
    person?: {
        avatarName: string | null;
        photoPath: string | null;
        label?: string;
        name: string;
        note?: React.ReactNode;
    };
    children: React.ReactNode;
}

// The dark panel at the top of a player's profile and of the results of a tournament.
const RecordPanel: React.FC<RecordPanelProps> = ({ person, children }) => {
    // The name of a winner stands under the title of the tournament.
    const Name = person?.label ? 'p' : 'h2';
    return (
        <section className="flex flex-wrap items-center gap-x-10 gap-y-5 rounded-xl bg-panel px-7 py-6 text-white shadow-panel">
            {person && (
                <div className="flex min-w-0 flex-auto items-center gap-4">
                    <Avatar
                        name={person.avatarName}
                        photoPath={person.photoPath}
                        className="h-[72px] w-[72px] text-2xl"
                    />
                    <div className="min-w-0">
                        {person.label && <div className="text-sm font-semibold text-panel-soft">{person.label}</div>}
                        <Name className="text-3xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
                            {person.name}
                        </Name>
                        {person.note && <div className="mt-0.5 text-sm text-panel-soft">{person.note}</div>}
                    </div>
                </div>
            )}
            {children}
        </section>
    );
};

interface FigureProps {
    label: string;
    // For the figures that matter most.
    large?: boolean;
    children: React.ReactNode;
}

// One number on the panel. Several of them belong in a <dl>.
export const Figure: React.FC<FigureProps> = ({ label, large, children }) => (
    <div className="min-w-0">
        <dt className="text-xs text-panel-soft">{label}</dt>
        <dd className={`tabular ${large ? 'text-3xl font-bold leading-tight' : 'text-lg font-semibold'}`}>
            {children}
        </dd>
    </div>
);

export default RecordPanel;
