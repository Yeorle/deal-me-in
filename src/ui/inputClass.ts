const base =
    'w-full bg-surface border border-line-field rounded text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger transition-colors';

export const inputClass = `${base} px-3 min-h-11`;
// Inside a table.
export const cellInputClass = `${base} px-2 py-1.5 text-center tabular`;
