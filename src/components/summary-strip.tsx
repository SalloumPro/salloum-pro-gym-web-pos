export function SummaryStrip({
  items,
  variant = "cards",
}: {
  items: { label: string; value: string | number; tone?: "positive" | "negative" }[];
  variant?: "cards" | "table";
}) {
  const cardClass = (tone?: "positive" | "negative") =>
    tone === "positive"
      ? "border-emerald-200 bg-emerald-50"
      : tone === "negative"
        ? "border-rose-200 bg-rose-50"
        : "border-[var(--line)] bg-[var(--surface)]";

  const labelClass = (tone?: "positive" | "negative") =>
    tone === "positive"
      ? "text-emerald-700"
      : tone === "negative"
        ? "text-rose-700"
        : "text-[var(--ink-muted)]";

  const toneClass = (tone?: "positive" | "negative") =>
    tone === "positive"
      ? "text-emerald-700"
      : tone === "negative"
        ? "text-rose-700"
        : "text-[var(--ink)]";
  if (variant === "table") {
    return (
      <div className="report-analysis-wrap mt-4 overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]">
        <table className="report-analysis-table w-full text-sm">
          <thead className="bg-[var(--surface-2)] text-xs uppercase tracking-wide text-[var(--ink-muted)]">
            <tr>
              {items.map((item) => (
                <th
                  key={item.label}
                  className="whitespace-normal break-words px-3 py-2.5 text-center align-middle font-semibold sm:px-4 sm:py-3"
                >
                  {item.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {items.map((item) => (
                <td
                  key={item.label}
                  className={`whitespace-normal break-words px-3 py-2.5 text-center align-middle font-[family-name:var(--font-display)] text-lg sm:px-4 sm:py-3 sm:text-xl ${toneClass(item.tone)} ${
                    item.tone === "positive"
                      ? "bg-emerald-50"
                      : item.tone === "negative"
                        ? "bg-rose-50"
                        : ""
                  }`}
                >
                  {item.value}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  const cols =
    items.length >= 5
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      : items.length === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : "grid-cols-2 sm:grid-cols-4";

  const accentClass = (tone?: "positive" | "negative") =>
    tone === "positive"
      ? "bg-[var(--success)]"
      : tone === "negative"
        ? "bg-[var(--danger)]"
        : "bg-gradient-brand";

  return (
    <div className={`mb-4 grid gap-2 sm:mb-6 sm:gap-3 ${cols}`}>
      {items.map((item) => (
        <div
          key={item.label}
          className={`group relative overflow-hidden rounded-2xl border px-4 py-3.5 transition hover:-translate-y-0.5 hover:border-[var(--brand)]/40 ${cardClass(item.tone)}`}
        >
          <span
            className={`absolute inset-x-0 top-0 h-[2px] opacity-80 ${accentClass(item.tone)}`}
            aria-hidden
          />
          <span
            className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-[var(--brand-soft)] opacity-0 blur-2xl transition group-hover:opacity-100"
            aria-hidden
          />
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.16em] sm:text-[11px] ${labelClass(item.tone)}`}
          >
            {item.label}
          </p>
          <p
            className={`mt-1.5 font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight tabular-nums sm:text-[1.65rem] ${toneClass(item.tone)}`}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
