import type { Prisma } from "@prisma/client";

/** Excludes balance pay-off receipts while keeping receipts whose notes are NULL. */
export const EXCLUDE_PAYOFF_RECEIPTS: Prisma.SalesInvoiceWhereInput = {
  OR: [{ notes: null }, { notes: { not: "Balance pay off" } }],
};
