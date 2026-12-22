interface DateRangeFilterProps {
  value: string;
  onChange: (value: string) => void;
}

const OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const DateRangeFilter = ({ value, onChange }: DateRangeFilterProps) => (
  <div className="inline-flex rounded-xl bg-secondary border border-gold/20 p-1 gap-1" role="group" aria-label="Date range filter">
    {OPTIONS.map((opt) => (
      <button
        key={opt.value}
        type="button"
        onClick={() => onChange(opt.value)}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
          value === opt.value
            ? "bg-gradient-to-r from-gold to-gold-light text-primary-foreground"
            : "text-muted-foreground hover:text-cream"
        }`}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

export default DateRangeFilter;
