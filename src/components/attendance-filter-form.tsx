"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/format";

function toYmd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function AttendanceFilterForm({
  from,
  to,
  q,
  className,
}: {
  from: string;
  to: string;
  q: string;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);

  function applyPreset(preset: "yesterday" | "today" | "month" | "year" | "all") {
    const now = new Date();
    let start = "";
    let end = "";

    if (preset === "today") {
      start = toYmd(now);
      end = start;
    } else if (preset === "yesterday") {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      start = toYmd(y);
      end = start;
    } else if (preset === "month") {
      start = toYmd(new Date(now.getFullYear(), now.getMonth(), 1));
      end = toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else if (preset === "year") {
      start = toYmd(new Date(now.getFullYear(), 0, 1));
      end = toYmd(new Date(now.getFullYear(), 11, 31));
    }

    if (fromRef.current) fromRef.current.value = start;
    if (toRef.current) toRef.current.value = end;
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      className={cn(
        "mb-4 space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3",
        className,
      )}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <div>
          <Label htmlFor="from">From</Label>
          <Input ref={fromRef} id="from" name="from" type="date" defaultValue={from} />
        </div>
        <div>
          <Label htmlFor="to">To</Label>
          <Input ref={toRef} id="to" name="to" type="date" defaultValue={to} />
        </div>
        <div>
          <Label htmlFor="q">Customer</Label>
          <Input id="q" name="q" defaultValue={q} placeholder="Name, code, or phone…" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "yesterday", label: "Yesterday" },
              { id: "today", label: "Today" },
              { id: "month", label: "Month" },
              { id: "year", label: "Year" },
              { id: "all", label: "All" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
            >
              {p.label}
            </button>
          ))}
        </div>

        <Button type="submit" variant="secondary">
          Apply filters
        </Button>
      </div>
    </form>
  );
}
