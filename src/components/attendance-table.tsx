"use client";

import { useMemo, useState, useTransition } from "react";
import { deleteAttendances } from "@/app/actions/attendance";
import { DataTable, Td, Tr } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/format";

export type AttendanceRow = {
  id: string;
  customerName: string;
  dateLabel: string;
  dateSort: string;
  planLabel: string;
  remainingLabel: string;
  remainingSort: number;
  expired: boolean;
  notes: string;
  editHref: string;
};

export function AttendanceTable({
  rows,
  editingId,
}: {
  rows: AttendanceRow[];
  editingId?: string | null;
}) {
  const [rawSelected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const selected = useMemo(() => {
    const valid = new Set(rows.map((r) => r.id));
    return new Set([...rawSelected].filter((id) => valid.has(id)));
  }, [rows, rawSelected]);

  const allSelected = rows.length > 0 && selected.size === rows.length;
  const someSelected = selected.size > 0 && !allSelected;

  function toggleOne(id: string) {
    setSelected(() => {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function deleteSelected() {
    const count = selected.size;
    if (count === 0) return;
    if (!window.confirm(`Delete ${count} attendance record${count === 1 ? "" : "s"}?`)) return;
    setError("");
    const ids = [...selected];
    start(async () => {
      try {
        await deleteAttendances(ids);
        setSelected(new Set());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = someSelected;
            }}
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))
            }
            disabled={rows.length === 0}
            className="size-4 rounded border-[var(--line)]"
          />
          Select all
        </label>
        <Button
          type="button"
          variant="danger"
          className="!min-h-8 px-2.5 py-1 text-xs"
          disabled={pending || selected.size === 0}
          onClick={deleteSelected}
        >
          {pending ? "Deleting…" : `Delete${selected.size ? ` (${selected.size})` : ""}`}
        </Button>
        {error ? (
          <p className="text-sm text-rose-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <DataTable
        columns={["", "Customer", "Date", "Plan", "Remaining", "Note"]}
        empty={rows.length === 0}
      >
        {rows.map((r) => (
          <Tr
            key={r.id}
            href={r.editHref}
            className={cn(
              r.expired && "bg-rose-500/15 hover:bg-rose-500/20",
              editingId === r.id && "bg-[var(--brand-soft)]",
            )}
          >
            <Td className="w-10">
              <span data-row-stop>
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={() => toggleOne(r.id)}
                  aria-label={`Select attendance for ${r.customerName}`}
                  className="size-4 rounded border-[var(--line)]"
                />
              </span>
            </Td>
            <Td className="font-medium">{r.customerName}</Td>
            <Td sortValue={r.dateSort}>{r.dateLabel}</Td>
            <Td>{r.planLabel}</Td>
            <Td
              sortValue={r.remainingSort}
              className={cn(r.expired && "font-semibold text-[var(--danger)]")}
            >
              {r.remainingLabel}
            </Td>
            <Td>{r.notes || "—"}</Td>
          </Tr>
        ))}
      </DataTable>
    </div>
  );
}
