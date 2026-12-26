import React from 'react';

// A time that counts. In our font a 1 is half as wide as a 0, so a centred time would move
// every second. The seconds get the same room whatever they are, and so everything before
// them stays where it is. A screen reader gets the time in one piece.
const Digits: React.FC<{ children: string }> = ({ children }) => {
    const [seconds = ''] = /\d\d$/.exec(children) ?? [];
    return (
        <>
            <span className="sr-only">{children}</span>
            <span aria-hidden className="whitespace-nowrap">
                {children.slice(0, children.length - seconds.length)}
                {seconds && <span className="inline-block w-[1.34em] text-left">{seconds}</span>}
            </span>
        </>
    );
};

export default Digits;
