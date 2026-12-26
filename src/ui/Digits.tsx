import React from 'react';

// A time that counts. In our font a 1 is half as wide as a 0, so without this the whole time
// would move with every second. Every digit gets the same room, a little less than a 0 has.
const Digits: React.FC<{ children: string }> = ({ children }) => (
    <span className="whitespace-nowrap">
        {[...children].map((character, i) =>
            /\d/.test(character) ? (
                <span key={i} className="inline-flex w-[0.66em] justify-center">
                    {character}
                </span>
            ) : (
                character
            ),
        )}
    </span>
);

export default Digits;
