interface ActionSelectProps {
    label: string;
    placeholder: string;
    options: readonly { value: string; label: string }[];
    onSelect: (value: string) => void;
    disabled?: boolean;
}

/** A select used as a menu: choosing an option runs an action, then it resets. */
export function ActionSelect({ label, placeholder, options, onSelect, disabled }: ActionSelectProps) {
    return (
        <select
            value=""
            aria-label={label}
            className="select-input select-compact"
            disabled={disabled}
            onChange={(e) => onSelect(e.target.value)}
        >
            <option value="" disabled>{placeholder}</option>
            {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    );
}
