"use client";

import { useMemo, useState } from "react";
import { Input, Label, TextArea } from "@/components/ui/input";
import { cn } from "@/lib/format";

export type AttendanceCustomerOption = {
  id: string;
  name: string;
  code: string;
  planLabel: string | null;
};

function todayInputValue() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Fields for recording one attendance day for several customers at once. */
export function AttendanceEntryFields({ customers }: { customers: AttendanceCustomerOption[] }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [defaultDate] = useState(todayInputValue);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [customers, query]);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <>
      <div>
        <Label htmlFor="attendanceDate">Date</Label>
        <Input
          id="attendanceDate"
          name="attendanceDate"
          type="date"
          defaultValue={defaultDate}
          required
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <Label htmlFor="attendance-customer-filter">
            Customers{selected.length ? ` (${selected.length} selected)` : ""}
          </Label>
          <div className="flex gap-3 text-xs">
            <button
              type="button"
              className="font-medium text-[var(--brand)] hover:underline"
              onClick={() =>
                setSelected((prev) => [...new Set([...prev, ...filtered.map((c) => c.id)])])
              }
            >
              Select shown
            </button>
            <button
              type="button"
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] hover:underline"
              onClick={() => setSelected([])}
            >
              Clear
            </button>
          </div>
        </div>
        {selected.map((id) => (
          <input key={id} type="hidden" name="customerIds" value={id} />
        ))}
        <Input
          id="attendance-customer-filter"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name or code…"
        />
        <div className="mt-2 max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--line)] p-1">
          {filtered.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-[var(--ink-faint)]">
              No matching customers
            </p>
          ) : (
            filtered.map((c) => {
              const checked = selected.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition",
                    checked ? "bg-[var(--brand)]/10" : "hover:bg-[var(--surface-2)]",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(c.id)}
                    className="h-4 w-4 rounded border-[var(--line)] accent-[var(--brand)]"
                  />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="shrink-0 text-xs text-[var(--ink-muted)]">
                    {c.planLabel ?? "No plan"}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </div>

      <div>
        <Label htmlFor="attendance-notes">Notes</Label>
        <TextArea id="attendance-notes" name="notes" rows={2} />
      </div>
    </>
  );
}
