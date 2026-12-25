// Reads an amount of money as people type it: "7.50" or "7,50", whatever the language of
// the system, and with spaces or apostrophes between the thousands. Null when it is empty,
// NaN when it cannot be read. "1,000" cannot: it could be one or a thousand.
export function parseAmount(text: string): number | null {
    const compact = text.replace(/[\s'’]/g, '');
    if (compact === '') return null;
    return /^\d+([.,]\d{0,2})?$/.test(compact) ? Number(compact.replace(',', '.')) : NaN;
}
