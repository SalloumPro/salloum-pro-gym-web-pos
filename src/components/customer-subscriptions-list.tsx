"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/input";
import { cn, membershipExpiryLabel } from "@/lib/format";
import {
  type SubscriptionSortKey,
  sortCustomerSubscriptions,
} from "@/lib/customer-profile-sort";

const NEAR_EXPIRY_DAYS = 7;

export type CustomerSubscriptionRow = {
  id: string;
  subscriptionName: string;
  expiryDate: string | null;
  isUnsubscribed: boolean;
  createdAt: string;
  sessionsLeft?: number | null;
};

function subscriptionStatus(
  expiryDate: string | null,
  isUnsubscribed: boolean,
  sessionsLeft?: number | null,
) {
  const now = new Date();
  const nearCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const expiry = expiryDate ? new Date(expiryDate) : null;
  const bySessions = sessionsLeft != null;

  if (
    isUnsubscribed ||
    (bySessions
      ? sessionsLeft <= 0
      : !expiry || Number.isNaN(expiry.getTime()) || expiry < now)
  ) {
    return {
      label: "Expired",
      className: "border-red-300 bg-red-200/80 text-red-950",
      dateClassName: "text-red-800",
    };
  }
  if (bySessions ? sessionsLeft <= 2 : expiry! <= nearCutoff) {
    return {
      label: "Near expiry",
      className: "border-yellow-300 bg-yellow-100 text-yellow-950",
      dateClassName: "text-yellow-800",
    };
  }
  return {
    label: "Current",
    className: "border-green-300 bg-green-100 text-green-950",
    dateClassName: "text-green-800",
  };
}

export function CustomerSubscriptionsList({
  subscriptions,
  sortKey: controlledSortKey,
  onSortKeyChange,
}: {
  subscriptions: CustomerSubscriptionRow[];
  sortKey?: SubscriptionSortKey;
  onSortKeyChange?: (key: SubscriptionSortKey) => void;
}) {
  const [uncontrolledSortKey, setUncontrolledSortKey] =
    useState<SubscriptionSortKey>("expiry");
  const sortKey = controlledSortKey ?? uncontrolledSortKey;

  const sorted = useMemo(
    () => sortCustomerSubscriptions(subscriptions, sortKey),
    [subscriptions, sortKey],
  );

  function setSortKey(next: SubscriptionSortKey) {
    onSortKeyChange?.(next);
    if (controlledSortKey === undefined) setUncontrolledSortKey(next);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-[family-name:var(--font-display)] text-base sm:text-lg">
          Subscriptions
        </h3>
        {subscriptions.length > 0 ? (
          <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-[var(--ink-muted)]">
            Sort by
            <Select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SubscriptionSortKey)}
              className="!min-h-9 w-[150px] py-1"
            >
              <option value="expiry">Expiry</option>
              <option value="plan">Plan</option>
              <option value="status">Status</option>
              <option value="created">Created</option>
            </Select>
          </label>
        ) : null}
      </div>

      <div className="mt-4 space-y-2">
        {sorted.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">No subscription history.</p>
        ) : (
          sorted.map((s) => {
            const status = subscriptionStatus(s.expiryDate, s.isUnsubscribed, s.sessionsLeft);
            return (
              <div
                key={s.id}
                className={cn(
                  "flex flex-wrap items-start justify-between gap-2 rounded-xl border px-3 py-2 text-sm",
                  status.className,
                )}
              >
                <div className="min-w-0">
                  <p className="min-w-0 break-words font-medium">{s.subscriptionName}</p>
                  <p className="text-xs opacity-80">{status.label}</p>
                </div>
                <span className={cn("shrink-0 font-medium", status.dateClassName)}>
                  {membershipExpiryLabel({
                    subscriptionExpiryDate: s.expiryDate,
                    subscriptionSessionsLeft: s.sessionsLeft,
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
