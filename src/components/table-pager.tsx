"use client";

import { IconChevronRight } from "@/components/icons";
import { PAGE_SIZE_OPTIONS } from "@/lib/table-sort";
import { cn } from "@/lib/format";

function pageNumbers(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const list = [...pages].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) result.push(null);
    result.push(n);
  });
  return result;
}

const pageBtn =
  "inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-xs font-semibold transition disabled:pointer-events-none disabled:opacity-40";

export function TablePager({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  className,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div
      className={cn(
        "no-print flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface-2)]/40 px-3 py-2 text-xs text-[var(--ink-muted)]",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <label className="inline-flex items-center gap-1.5">
          Show
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--surface)] px-1.5 text-xs font-semibold text-[var(--ink)] outline-none focus:border-[var(--brand)]"
            aria-label="Rows per page"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          rows
        </label>
        <span className="tabular-nums">
          {from}–{to} of {total}
        </span>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={cn(pageBtn, "hover:bg-[var(--surface-3)]")}
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <IconChevronRight className="h-3.5 w-3.5 rotate-180" />
          </button>
          {pageNumbers(page, totalPages).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} className="px-1">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                aria-current={n === page ? "page" : undefined}
                onClick={() => onPageChange(n)}
                className={cn(
                  pageBtn,
                  n === page
                    ? "bg-gradient-brand text-white shadow-glow"
                    : "text-[var(--ink)] hover:bg-[var(--surface-3)]",
                )}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            className={cn(pageBtn, "hover:bg-[var(--surface-3)]")}
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            <IconChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function SortIndicator({ dir }: { dir: "asc" | "desc" | null }) {
  return (
    <span
      aria-hidden="true"
      data-sort-indicator="true"
      className={cn(
        "no-print inline-flex flex-col text-[8px] leading-[7px] transition",
        dir ? "text-[var(--brand)]" : "opacity-40 group-hover/th:opacity-80",
      )}
    >
      <span className={cn(dir === "desc" && "opacity-30")}>▲</span>
      <span className={cn(dir === "asc" && "opacity-30")}>▼</span>
    </span>
  );
}
