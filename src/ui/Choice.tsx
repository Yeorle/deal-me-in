interface ChoiceProps<T extends string> {
    label: string;
    options: { value: T; label: string; color?: string }[];
    value: T;
    onChange: (value: T) => void;
}

// One of a few options, all visible: tabs, a language, a colour.
function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {options.map((option) => {
                const isSelected = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onChange(option.value)}
                        className={`flex items-center gap-2.5 rounded border px-4 py-2 text-sm font-medium transition-colors ${
                            isSelected
                                ? 'border-accent bg-accent text-white'
                                : 'border-line bg-surface text-ink hover:bg-surface-sunken'
                        }`}
                    >
                        {option.color && (
                            <span
                                className="h-4 w-4 rounded-full border border-white"
                                style={{ backgroundColor: option.color }}
                            />
                        )}
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export default Choice;
