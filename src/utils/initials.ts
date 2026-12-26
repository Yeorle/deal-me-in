// "Marcus Oyelaran" becomes "MO", and "Phil" becomes "P". Spreading a word keeps letters
// together that take more than one character.
export function initials(name: string): string {
    const words = name.trim().split(/\s+/);
    const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
    return picked
        .map((word) => [...(word ?? '')][0] ?? '')
        .join('')
        .toUpperCase();
}
