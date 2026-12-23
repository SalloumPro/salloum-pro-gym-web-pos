"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { deleteSalesAction } from "@/app/actions/sales";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import {
  formatDateTime,
  formatPaymentMethod,
  money,
} from "@/lib/format";
import {
  type ReceiptSortKey,
  sortCustomerReceipts,
} from "@/lib/customer-profile-sort";

export type SelectableSalesReceiptRow = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  notes: string | null;
  totalAmount: number;
  customerName?: string | null;
  quantity?: number | null;
};

export function SelectableSalesReceipts({
  receipts,
}: {
  receipts: SelectableSalesReceiptRow[];
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<ReceiptSortKey>("date");
  const [listError, setListError] = useState("");
  const [pending, start] = useTransition();

  const sortedReceipts = useMemo(
    () => sortCustomerReceipts(receipts, sortKey),
    [receipts, sortKey],
  );

  const allSelected =
    sortedReceipts.length > 0 && selected.size === sortedReceipts.length;
  const someSelected = selected.size > 0 && !allSelected;
  const selectedCount = selected.size;

  useEffect(() => {
    setSelected((prev) => {
      const valid = new Set(receipts.map((r) => r.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [receipts]);

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(sortedReceipts.map((r) => r.id)));
  }

  function deleteSelected() {
    if (selectedCount === 0) return;
    const confirmed = window.confirm(
      `Are you sure to delete ${selectedCount} receipt${selectedCount === 1 ? "" : "s"}? The deleted receipt${selectedCount === 1 ? "" : "s"} will be unreachable.`,
    );
    if (!confirmed) return;
    setListError("");
    const ids = [...selected];
    start(async () => {
      try {
        await deleteSalesAction(ids);
        setSelected(new Set());
      } catch (err) {
        const message = err instanceof Error ? err.message : "Delete failed";
        if (message.includes("NEXT_REDIRECT")) throw err;
        setListError(message);
      }
    });
  }

  if (receipts.length === 0) {
    return <p className="text-sm text-[var(--ink-muted)]">No receipts.</p>;
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = someSelected;
            }}
            onChange={toggleAll}
            className="size-4 rounded border-[var(--line)]"
          />
          Select all
        </label>
        <Button
          type="button"
          variant="danger"
          className="!min-h-8 px-2.5 py-1 text-xs"
          disabled={pending || selectedCount === 0}
          onClick={deleteSelected}
        >
          {pending ? "Deleting…" : `Delete${selectedCount ? ` (${selectedCount})` : ""}`}
        </Button>
        <label className="ml-auto inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-[var(--ink-muted)]">
          Sort by
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as ReceiptSortKey)}
            className="!min-h-9 w-[140px] py-1"
          >
            <option value="date">Date</option>
            <option value="invoice">Receipt #</option>
            <option value="payment">Payment</option>
            <option value="total">Total</option>
          </Select>
        </label>
      </div>

      {listError ? (
        <p className="mb-2 text-sm text-rose-600" role="alert">
          {listError}
        </p>
      ) : null}

      <div className="space-y-2">
        {sortedReceipts.map((inv) => {
          const checked = selected.has(inv.id);
          const meta = [
            formatDateTime(inv.invoiceDate),
            formatPaymentMethod(inv.paymentMethod, inv.notes),
            inv.customerName || null,
            inv.quantity != null ? `qty ${inv.quantity}` : null,
          ].filter(Boolean);

          return (
            <div
              key={inv.id}
              className="flex items-stretch gap-2 rounded-xl bg-[var(--surface-2)] pr-1"
            >
              <label className="flex items-center px-3">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOne(inv.id)}
                  className="size-4 rounded border-[var(--line)]"
                  aria-label={`Select ${inv.invoiceNumber}`}
                />
              </label>

              <Link
                href={`/app/home?receipt=${inv.id}`}
                className="flex min-w-0 flex-1 items-start justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--surface-3)]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{inv.invoiceNumber}</p>
                  <p className="text-xs text-[var(--ink-muted)]">{meta.join(" · ")}</p>
                </div>
                <p className="shrink-0 font-semibold">{money(inv.totalAmount)}</p>
              </Link>
            </div>
          );
        })}
      </div>
    </>
  );
}
