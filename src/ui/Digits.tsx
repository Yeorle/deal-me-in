import React from 'react';

// A time that counts. In our font a 1 is half as wide as a 0, so the whole time would move
// every second. The two digits of the seconds always get the same room; the others change so
// rarely that they can keep their natural width.
const Digits: React.FC<{ children: string }> = ({ children }) => {
    const [seconds = ''] = /\d\d$/.exec(children) ?? [];
    return (
        <span className="whitespace-nowrap">
            {children.slice(0, children.length - seconds.length)}
            {[...seconds].map((digit, i) => (
                <span key={i} className="inline-flex w-[0.64em] justify-center">
                    {digit}
                </span>
            ))}
        </span>
    );
};

export default Digits;
