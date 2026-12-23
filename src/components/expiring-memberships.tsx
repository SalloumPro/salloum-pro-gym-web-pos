"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Select } from "@/components/ui/input";
import { formatDate } from "@/lib/format";

export type MembershipRow = {
  id: string;
  name: string;
  subscriptionName: string | null;
  subscriptionExpiryDate: string | null;
};

type SortKey = "customer" | "plan" | "expiry";

export function ExpiringMemberships({
  rows,
  nearExpiryDays = 7,
  embedded = false,
}: {
  rows: MembershipRow[];
  nearExpiryDays?: number;
  embedded?: boolean;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("expiry");

  const sorted = useMemo(() => {
    const list = [...rows];
    list.sort((a, b) => {
      if (sortKey === "customer") {
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      if (sortKey === "plan") {
        return (a.subscriptionName ?? "").localeCompare(b.subscriptionName ?? "", undefined, {
          sensitivity: "base",
        });
      }
      const aTime = a.subscriptionExpiryDate
        ? new Date(a.subscriptionExpiryDate).getTime()
        : Number.POSITIVE_INFINITY;
      const bTime = b.subscriptionExpiryDate
        ? new Date(b.subscriptionExpiryDate).getTime()
        : Number.POSITIVE_INFINITY;
      return aTime - bTime;
    });
    return list;
  }, [rows, sortKey]);

  return (
    <section
      className={
        embedded
          ? undefined
          : "h-fit rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {embedded ? (
          <p className="text-xs text-[var(--ink-muted)]">
            Expiring within {nearExpiryDays} {nearExpiryDays === 1 ? "day" : "days"}
          </p>
        ) : (
          <h3 className="font-[family-name:var(--font-display)] text-base sm:text-lg">
            Memberships expiring soon
          </h3>
        )}
        <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-[var(--ink-muted)]">
          Sort by:
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="!min-h-9 w-[170px] py-1"
          >
            <option value="expiry">Expiry date</option>
            <option value="customer">Customer</option>
            <option value="plan">Subscription plan</option>
          </Select>
        </label>
      </div>

      <div className="mt-4 space-y-2">
        {sorted.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">
            No memberships expiring in {nearExpiryDays} days.
          </p>
        ) : (
          sorted.map((c) => (
            <Link
              key={c.id}
              href={`/app/customers/${c.id}`}
              className="flex items-start justify-between gap-3 rounded-xl bg-[var(--surface-2)] px-3 py-2.5 hover:bg-[var(--surface-3)]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <p className="truncate text-xs text-[var(--ink-muted)]">
                  {c.subscriptionName ?? "—"}
                </p>
              </div>
              <p className="shrink-0 text-xs font-medium text-[var(--warning)]">
                {formatDate(c.subscriptionExpiryDate)}
              </p>
            </Link>
          ))
        )}
      </div>
    </section>
  );
}
