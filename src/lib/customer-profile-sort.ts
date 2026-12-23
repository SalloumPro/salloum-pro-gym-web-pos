import { formatPaymentMethod } from "@/lib/format";

export const SUBSCRIPTION_SORT_KEYS = ["expiry", "plan", "status", "created"] as const;
export type SubscriptionSortKey = (typeof SUBSCRIPTION_SORT_KEYS)[number];

export const RECEIPT_SORT_KEYS = ["date", "invoice", "payment", "total"] as const;
export type ReceiptSortKey = (typeof RECEIPT_SORT_KEYS)[number];

const NEAR_EXPIRY_DAYS = 7;

export function parseSubscriptionSortKey(
  value: string | null | undefined,
): SubscriptionSortKey {
  if (value && (SUBSCRIPTION_SORT_KEYS as readonly string[]).includes(value)) {
    return value as SubscriptionSortKey;
  }
  return "expiry";
}

export function parseReceiptSortKey(value: string | null | undefined): ReceiptSortKey {
  if (value && (RECEIPT_SORT_KEYS as readonly string[]).includes(value)) {
    return value as ReceiptSortKey;
  }
  return "date";
}

function subscriptionStatusRank(
  expiryDate: Date | string | null | undefined,
  isUnsubscribed: boolean,
) {
  const now = new Date();
  const nearCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const expiry =
    expiryDate == null
      ? null
      : expiryDate instanceof Date
        ? expiryDate
        : new Date(expiryDate);

  if (isUnsubscribed || !expiry || Number.isNaN(expiry.getTime()) || expiry < now) {
    return 2;
  }
  if (expiry <= nearCutoff) return 1;
  return 0;
}

export function sortCustomerSubscriptions<
  T extends {
    subscriptionName: string;
    expiryDate: Date | string | null;
    isUnsubscribed: boolean;
    createdAt: Date | string;
  },
>(list: T[], sortKey: SubscriptionSortKey): T[] {
  const sorted = [...list];
  sorted.sort((a, b) => {
    if (sortKey === "plan") {
      return a.subscriptionName.localeCompare(b.subscriptionName, undefined, {
        sensitivity: "base",
      });
    }
    if (sortKey === "status") {
      const aRank = subscriptionStatusRank(a.expiryDate, a.isUnsubscribed);
      const bRank = subscriptionStatusRank(b.expiryDate, b.isUnsubscribed);
      if (aRank !== bRank) return aRank - bRank;
      return a.subscriptionName.localeCompare(b.subscriptionName, undefined, {
        sensitivity: "base",
      });
    }
    if (sortKey === "created") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    const aTime = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.POSITIVE_INFINITY;
    const bTime = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.POSITIVE_INFINITY;
    return aTime - bTime;
  });
  return sorted;
}

export function sortCustomerReceipts<
  T extends {
    invoiceNumber: string;
    invoiceDate: Date | string;
    paymentMethod: string;
    notes: string | null;
    totalAmount: number;
  },
>(list: T[], sortKey: ReceiptSortKey): T[] {
  const sorted = [...list];
  sorted.sort((a, b) => {
    if (sortKey === "invoice") {
      return a.invoiceNumber.localeCompare(b.invoiceNumber, undefined, {
        sensitivity: "base",
        numeric: true,
      });
    }
    if (sortKey === "payment") {
      const aPay = formatPaymentMethod(a.paymentMethod, a.notes);
      const bPay = formatPaymentMethod(b.paymentMethod, b.notes);
      return aPay.localeCompare(bPay, undefined, { sensitivity: "base" });
    }
    if (sortKey === "total") {
      return b.totalAmount - a.totalAmount;
    }
    return new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime();
  });
  return sorted;
}
