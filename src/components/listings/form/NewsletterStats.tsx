"use client";

// 28 Dec 2026 (owner: "Newsletter business er subscriber kintu traffic"):
// Newsletters had no place on the form for their own numbers; the
// Subscribers quick stat was only the total of the Social Media Accounts
// rows. These four fields write the newsletter's existing quick-stat
// columns (subscribers, open_rate, click_through_rate, unsubscribe_rate).
const FIELDS = [
  { key: "subscribers", label: "Subscribers", step: "1", hint: "Active subscribers today" },
  { key: "open_rate", label: "Open rate (%)", step: "any", hint: "Average, last 3 months" },
  { key: "click_through_rate", label: "Click-through rate (%)", step: "any", hint: "Average, last 3 months" },
  { key: "unsubscribe_rate", label: "Unsubscribe rate (%)", step: "any", hint: "Average per issue" },
] as const;

export default function NewsletterStats({
  values,
  onChange,
  inputClassName,
}: {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  inputClassName: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <label htmlFor={`nl-${f.key}`} className="text-sm font-semibold text-ink-soft">
            {f.label}
          </label>
          <input
            id={`nl-${f.key}`}
            type="number"
            min="0"
            step={f.step}
            value={values[f.key] ?? ""}
            onChange={(e) => onChange(f.key, e.target.value)}
            className={inputClassName}
          />
          <span className="text-xs text-ink-faint">{f.hint}</span>
        </div>
      ))}
    </div>
  );
}
