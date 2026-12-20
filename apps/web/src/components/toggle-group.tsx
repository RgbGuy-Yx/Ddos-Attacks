type Props<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
};

export function ToggleGroup<T extends string>({ label, value, options, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 text-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          aria-label={`${label}: ${option.label}`}
          className="rounded-md border border-border px-3 py-1 focus-visible:outline-2 focus-visible:outline-sky-400 aria-pressed:border-sky-500 aria-pressed:bg-card aria-pressed:font-semibold"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
