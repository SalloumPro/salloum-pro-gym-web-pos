"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

function toYmd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ReceiptsFilterForm({
  q,
  kind,
  payment,
  from,
  to,
}: {
  q: string;
  kind: string;
  payment: string;
  from: string;
  to: string;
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
      className="mb-4 space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3"
    >
      <input type="hidden" name="tab" value="receipts" />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Invoice #, customer, supplier, or user…"
        />
        <Select name="kind" defaultValue={kind}>
          <option value="all">Sales &amp; Purchases</option>
          <option value="sales">Sales</option>
          <option value="purchases">Purchases</option>
        </Select>
        <Select name="payment" defaultValue={payment}>
          <option value="all">All payments</option>
          <option value="CASH">Cash</option>
          <option value="CREDIT">Credit</option>
          <option value="WISH">Wish</option>
          <option value="PAY_OFF">Pay Off</option>
          <option value="OTHER">Other</option>
        </Select>
        <Input ref={fromRef} name="from" type="date" defaultValue={from} aria-label="From date" />
        <Input ref={toRef} name="to" type="date" defaultValue={to} aria-label="To date" />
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

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="secondary">
            Apply filters
          </Button>
        </div>
      </div>
    </form>
  );
}
