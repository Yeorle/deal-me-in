import React from 'react';

// A time that counts. In our font a 1 is half as wide as a 0, so without this the whole time
// would move with every second. One `ch` is the width of a 0.
const Digits: React.FC<{ children: string }> = ({ children }) => (
    <span className="whitespace-nowrap">
        {[...children].map((character, i) =>
            /\d/.test(character) ? (
                <span key={i} className="inline-block w-[1ch] text-center">
                    {character}
                </span>
            ) : (
                character
            ),
        )}
    </span>
);

export default Digits;
