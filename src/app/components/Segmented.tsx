interface SegmentedProps<T extends string> {
    label: string;
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}

/** A row of toggle buttons with exactly one pressed. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
    return (
        <div role="group" aria-label={label} className="segmented">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    className="segment"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}
