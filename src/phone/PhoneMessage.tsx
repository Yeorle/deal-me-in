import React from 'react';

interface PhoneMessageProps {
    title: string;
    text?: string;
    children?: React.ReactNode;
}

// Instead of the tournament, when there is none to show.
const PhoneMessage: React.FC<PhoneMessageProps> = ({ title, text, children }) => (
    <main className="flex min-h-dvh flex-col justify-center gap-5 px-6 py-8 text-center font-sans text-base text-ink">
        <img src="./logo.png" alt="" className="mx-auto h-16 w-16" />
        <h1 className="text-balance text-2xl font-bold leading-8 tracking-tight">{title}</h1>
        {text && <p className="text-pretty text-ink-muted">{text}</p>}
        {children}
    </main>
);

export default PhoneMessage;
