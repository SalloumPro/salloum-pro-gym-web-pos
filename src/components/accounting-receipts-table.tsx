"use client";

import { useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { deleteSalesAction } from "@/app/actions/sales";
import { deletePurchasesAction } from "@/app/actions/accounting";
import { IconTrash } from "@/components/icons";
import { HEADER_ACTIONS_SLOT_ID } from "@/components/page-header";
import { SortIndicator, TablePager } from "@/components/table-pager";
import { Button } from "@/components/ui/button";
import { cn, formatDateTime, money } from "@/lib/format";
import { DEFAULT_PAGE_SIZE } from "@/lib/table-sort";

export type AccountingReceiptRow = {
  key: string;
  id: string;
  kind: "sale" | "purchase";
  href: string;
  invoiceNumber: string;
  date: string;
  party: string;
  type: string;
  payment: string;
  total: number;
};

type SortKey = "invoiceNumber" | "date" | "party" | "type" | "payment" | "total";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "invoiceNumber", label: "Invoice" },
  { key: "date", label: "Date" },
  { key: "party", label: "Customer / Supplier" },
  { key: "type", label: "Type" },
  { key: "payment", label: "Payment" },
  { key: "total", label: "Total" },
];

function compare(a: AccountingReceiptRow, b: AccountingReceiptRow, key: SortKey) {
  if (key === "total") return a.total - b.total;
  if (key === "date") return new Date(a.date).getTime() - new Date(b.date).getTime();
  return a[key].localeCompare(b[key], undefined, { numeric: true, sensitivity: "base" });
}

export function AccountingReceiptsTable({
  rows,
  defaultPageSize = DEFAULT_PAGE_SIZE,
}: {
  rows: AccountingReceiptRow[];
  defaultPageSize?: number;
}) {
  const router = useRouter();
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);
  const [rawSelected, setSelected] = useState<Set<string>>(new Set());
  const [rawPage, setPage] = useState(1);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const list = [...rows].sort((a, b) => compare(a, b, sort.key));
    return sort.dir === "asc" ? list : list.reverse();
  }, [rows, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(rawPage, totalPages);
  const pageRows = useMemo(
    () => sorted.slice((page - 1) * pageSize, page * pageSize),
    [sorted, page, pageSize],
  );

  const selected = useMemo(() => {
    const valid = new Set(rows.map((r) => r.key));
    return new Set([...rawSelected].filter((k) => valid.has(k)));
  }, [rows, rawSelected]);

  const pageSelectedCount = pageRows.filter((r) => selected.has(r.key)).length;
  const allSelected = pageRows.length > 0 && pageSelectedCount === pageRows.length;
  const someSelected = pageSelectedCount > 0 && !allSelected;

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev?.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
    setPage(1);
  }

  function toggleOne(key: string) {
    setSelected(() => {
      const next = new Set(selected);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    const next = new Set(selected);
    for (const r of pageRows) {
      if (allSelected) next.delete(r.key);
      else next.add(r.key);
    }
    setSelected(next);
  }

  function deleteSelected() {
    const count = selected.size;
    if (count === 0) return;
    if (
      !window.confirm(
        `Are you sure to delete ${count} receipt${count === 1 ? "" : "s"}? The deleted receipt${count === 1 ? "" : "s"} will be unreachable.`,
      )
    ) {
      return;
    }
    const chosen = rows.filter((r) => selected.has(r.key));
    const saleIds = chosen.filter((r) => r.kind === "sale").map((r) => r.id);
    const purchaseIds = chosen.filter((r) => r.kind === "purchase").map((r) => r.id);
    setError("");
    start(async () => {
      try {
        if (saleIds.length) await deleteSalesAction(saleIds);
        if (purchaseIds.length) await deletePurchasesAction(purchaseIds);
        setSelected(new Set());
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  const headerSlot =
    selected.size > 0 && typeof document !== "undefined"
      ? document.getElementById(HEADER_ACTIONS_SLOT_ID)
      : null;

  return (
    <div>
      {headerSlot
        ? createPortal(
            <Button
              type="button"
              variant="danger"
              disabled={pending}
              onClick={deleteSelected}
              title={`Delete ${selected.size} selected`}
              className="max-sm:px-3"
            >
              <IconTrash className="h-4 w-4" />
              {pending ? (
                <span className="max-sm:sr-only">Deleting…</span>
              ) : (
                <span>
                  <span className="max-sm:sr-only">Delete </span>({selected.size})
                </span>
              )}
            </Button>,
            headerSlot,
          )
        : null}

      {error ? (
        <p className="mb-3 text-sm text-rose-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] sm:rounded-2xl">
        <div className="-mx-px overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="bg-[var(--surface-2)] text-[10.5px] uppercase tracking-wide text-[var(--ink-muted)]">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected;
                    }}
                    onChange={toggleAll}
                    className="size-4 rounded border-[var(--line)]"
                    aria-label="Select all receipts"
                  />
                </th>
                {COLUMNS.map((col) => {
                  const activeSort = sort?.key === col.key ? sort.dir : null;
                  return (
                    <th key={col.key} className="whitespace-normal break-words px-3 py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="group/th inline-flex items-center gap-1.5 uppercase tracking-[0.1em] hover:text-[var(--ink)]"
                      >
                        {col.label}
                        <SortIndicator dir={activeSort} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {pageRows.map((r) => (
                <tr
                  key={r.key}
                  tabIndex={0}
                  role="link"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("[data-row-stop]")) return;
                    router.push(r.href);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") router.push(r.href);
                  }}
                  className={cn(
                    "cursor-pointer hover:bg-[var(--surface-2)]/70",
                    selected.has(r.key) && "bg-[var(--brand-soft)]",
                  )}
                >
                  <td className="px-3 py-2" data-row-stop>
                    <input
                      type="checkbox"
                      checked={selected.has(r.key)}
                      onChange={() => toggleOne(r.key)}
                      className="size-4 rounded border-[var(--line)]"
                      aria-label={`Select ${r.invoiceNumber}`}
                    />
                  </td>
                  <td className="whitespace-normal break-words px-3 py-2 font-mono text-xs">
                    {r.invoiceNumber}
                  </td>
                  <td className="whitespace-normal break-words px-3 py-2">
                    {formatDateTime(r.date)}
                  </td>
                  <td className="max-w-[14rem] whitespace-normal break-words px-3 py-2 font-medium sm:max-w-xs">
                    {r.party}
                  </td>
                  <td className="whitespace-normal break-words px-3 py-2">{r.type}</td>
                  <td className="whitespace-normal break-words px-3 py-2">{r.payment}</td>
                  <td className="whitespace-normal break-words px-3 py-2">{money(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sorted.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-[var(--ink-muted)]">
            No records found.
          </div>
        ) : (
          <TablePager
            total={sorted.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}