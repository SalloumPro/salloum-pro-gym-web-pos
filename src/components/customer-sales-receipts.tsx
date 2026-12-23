"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { deleteSalesAction, updateBalancePayOff } from "@/app/actions/sales";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  formatDateTime,
  formatPaymentMethod,
  isBalancePayOffReceipt,
  money,
} from "@/lib/format";
import {
  type ReceiptSortKey,
  sortCustomerReceipts,
} from "@/lib/customer-profile-sort";

export type CustomerReceiptRow = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  notes: string | null;
  totalAmount: number;
};

export function CustomerSalesReceipts({
  customerId,
  customerName,
  balance,
  receipts,
  sortKey: controlledSortKey,
  onSortKeyChange,
}: {
  customerId: string;
  customerName: string;
  balance: number;
  receipts: CustomerReceiptRow[];
  sortKey?: ReceiptSortKey;
  onSortKeyChange?: (key: ReceiptSortKey) => void;
}) {
  const [editing, setEditing] = useState<CustomerReceiptRow | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uncontrolledSortKey, setUncontrolledSortKey] =
    useState<ReceiptSortKey>("date");
  const sortKey = controlledSortKey ?? uncontrolledSortKey;
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const sortedReceipts = useMemo(
    () => sortCustomerReceipts(receipts, sortKey),
    [receipts, sortKey],
  );

  function setSortKey(next: ReceiptSortKey) {
    onSortKeyChange?.(next);
    if (controlledSortKey === undefined) setUncontrolledSortKey(next);
  }

  const allSelected =
    sortedReceipts.length > 0 && selected.size === sortedReceipts.length;
  const someSelected = selected.size > 0 && !allSelected;
  const selectedCount = selected.size;

  const maxAmount = editing
    ? Number((balance + editing.totalAmount).toFixed(4))
    : balance;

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

  useEffect(() => {
    if (!editing) return;
    setAmount(String(editing.totalAmount));
    setError("");
    const t = window.setTimeout(() => inputRef.current?.select(), 0);
    return () => window.clearTimeout(t);
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) setEditing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, pending]);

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

  function submitPayOff() {
    if (!editing) return;
    setError("");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter a valid amount");
      return;
    }
    if (value > maxAmount) {
      setError(`Amount cannot exceed ${money(maxAmount)}`);
      return;
    }
    start(async () => {
      try {
        await updateBalancePayOff(editing.id, value);
        setEditing(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Update failed";
        if (message.includes("NEXT_REDIRECT")) throw err;
        setError(message);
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
          const isPayOff = isBalancePayOffReceipt(inv.notes);
          const checked = selected.has(inv.id);
          const rowClassName =
            "flex min-w-0 flex-1 items-start justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--surface-3)]";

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

              {isPayOff ? (
                <button
                  type="button"
                  className={rowClassName}
                  onClick={() => setEditing(inv)}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{inv.invoiceNumber}</p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {formatDateTime(inv.invoiceDate)} ·{" "}
                      {formatPaymentMethod(inv.paymentMethod, inv.notes)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold">{money(inv.totalAmount)}</p>
                </button>
              ) : (
                <Link href={`/app/home?receipt=${inv.id}`} className={rowClassName}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{inv.invoiceNumber}</p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {formatDateTime(inv.invoiceDate)} ·{" "}
                      {formatPaymentMethod(inv.paymentMethod, inv.notes)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold">{money(inv.totalAmount)}</p>
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#020410]/60 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (!pending && e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id={titleId}
              className="font-[family-name:var(--font-display)] text-lg text-[var(--ink)]"
            >
              Edit pay off
            </h3>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              {customerName} · {editing.invoiceNumber} · Available{" "}
              {money(maxAmount)}
            </p>

            <div className="mt-4">
              <Label htmlFor={`edit-payoff-${customerId}`}>Amount</Label>
              <Input
                ref={inputRef}
                id={`edit-payoff-${customerId}`}
                type="number"
                min={0.01}
                step="0.01"
                inputMode="decimal"
                value={amount}
                disabled={pending}
                onChange={(e) => setAmount(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submitPayOff();
                  }
                }}
              />
            </div>

            {error ? (
              <p className="mt-2 text-sm text-rose-600" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="button" disabled={pending} onClick={submitPayOff}>
                {pending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
