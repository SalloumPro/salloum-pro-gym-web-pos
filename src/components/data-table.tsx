"use client";

import { cloneElement, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SortIndicator, TablePager } from "@/components/table-pager";
import { cn } from "@/lib/format";
import {
  DEFAULT_PAGE_SIZE,
  cellSortText,
  compareSortable,
  flattenElements,
  nextSort,
  type SortState,
} from "@/lib/table-sort";

export function DataTable({
  columns,
  children,
  empty,
  defaultPageSize = DEFAULT_PAGE_SIZE,
}: {
  columns: string[];
  children: React.ReactNode;
  empty?: boolean;
  defaultPageSize?: number;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [rawPage, setPage] = useState(1);

  const rows = useMemo(() => flattenElements(children), [children]);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const keyed = rows.map((row, i) => {
      const cells = flattenElements(row.props.children);
      const cell = cells[sort.index];
      return { row, i, text: cell ? cellSortText(cell) : "" };
    });
    keyed.sort((a, b) => compareSortable(a.text, b.text, sort.dir) || a.i - b.i);
    return keyed.map((k) => k.row);
  }, [rows, sort]);

  const total = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(rawPage, totalPages);
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  // Off-page rows stay mounted but hidden, so print and PDF export still include every row.
  const renderedRows = sortedRows.map((row, i) => {
    const offPage = i < start || i >= end;
    if (typeof row.type === "string") {
      const props = row.props as { className?: string };
      return cloneElement(row as React.ReactElement<{ className?: string }>, {
        className: cn(props.className, offPage && "hidden print:table-row"),
      });
    }
    return cloneElement(row as React.ReactElement<{ pagerHidden?: boolean }>, {
      pagerHidden: offPage,
    });
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
      <div className="-mx-px overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="border-b border-[var(--line)] bg-[var(--surface-2)]/70 text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            <tr>
              {columns.map((col, index) => {
                const dir = sort?.index === index ? sort.dir : null;
                return (
                  <th
                    key={`${col}-${index}`}
                    aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                    className="group/th whitespace-normal break-words px-3 py-2 font-semibold"
                  >
                    {col ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSort((prev) => nextSort(prev, index));
                          setPage(1);
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 uppercase tracking-[0.1em] transition hover:text-[var(--ink)]",
                          dir && "text-[var(--ink)]",
                        )}
                      >
                        {col}
                        <SortIndicator dir={dir} />
                      </button>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">{renderedRows}</tbody>
        </table>
      </div>
      {empty || total === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
          No records found.
        </div>
      ) : (
        <TablePager
          total={total}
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
  );
}

export function Tr({
  children,
  className,
  href,
  onClick,
  pagerHidden,
}: {
  children: React.ReactNode;
  className?: string;
  href?: string;
  onClick?: React.MouseEventHandler<HTMLTableRowElement>;
  pagerHidden?: boolean;
}) {
  const router = useRouter();

  return (
    <tr
      className={cn(
        "transition-colors",
        className ?? "hover:bg-[var(--brand-soft)]",
        (href || onClick) &&
          "cursor-pointer focus-visible:bg-[var(--brand-soft)] focus-visible:outline-none",
        pagerHidden && "hidden print:table-row",
      )}
      tabIndex={href ? 0 : undefined}
      role={href ? "link" : undefined}
      onClick={
        href
          ? (e) => {
              if ((e.target as HTMLElement).closest("[data-row-stop]")) return;
              router.push(href);
            }
          : onClick
            ? (e) => {
                if ((e.target as HTMLElement).closest("[data-row-stop]")) return;
                onClick(e);
              }
            : undefined
      }
      onKeyDown={
        href
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                if ((e.target as HTMLElement).closest("[data-row-stop]")) return;
                e.preventDefault();
                router.push(href);
              }
            }
          : undefined
      }
    >
      {children}
    </tr>
  );
}

export function Td({
  children,
  className,
  wrap,
  sortValue,
}: {
  children: React.ReactNode;
  className?: string;
  wrap?: boolean;
  /** Value used for column sorting when the cell content isn't plain text. */
  sortValue?: string | number;
}) {
  return (
    <td
      data-sort={sortValue}
      className={cn(
        "whitespace-normal break-words px-3 py-2 text-[var(--ink)]",
        wrap && "max-w-[14rem] sm:max-w-xs",
        className,
      )}
    >
      {children}
    </td>
  );
}
