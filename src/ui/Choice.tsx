interface ChoiceProps<T extends string> {
    label: string;
    options: { value: T; label: string; color?: string }[];
    value: T;
    onChange: (value: T) => void;
    children?: React.ReactNode; // a button that belongs to it, after the options
    isNarrow?: boolean; // in a small window, where every pixel counts
}

// One of a few options, all visible: tabs, a language, a colour.
function Choice<T extends string>({ label, options, value, onChange, children, isNarrow }: ChoiceProps<T>) {
    return (
        <div
            role="group"
            aria-label={label}
            className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-surface-well p-1 shadow-well"
        >
            {options.map((option) => {
                const isSelected = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onChange(option.value)}
                        className={`flex min-h-10 items-center gap-2 rounded text-sm font-semibold transition-colors ${
                            isNarrow ? 'px-2.5 min-[1260px]:px-3.5' : 'px-3.5'
                        } ${
                            isSelected
                                ? 'bg-surface text-ink shadow-raised ring-1 ring-accent'
                                : 'text-ink-muted hover:text-ink'
                        }`}
                    >
                        {option.color && (
                            <span
                                className="h-4 w-4 rounded-full forced-color-adjust-none"
                                style={{ backgroundColor: option.color }}
                            />
                        )}
                        {option.label}
                    </button>
                );
            })}
            {children}
        </div>
    );
}

export default Choice;
