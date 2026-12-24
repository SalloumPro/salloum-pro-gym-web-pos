import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeSalesProfit } from "@/lib/fifo-profit";
import { formatPaymentMethod, isBalancePayOffReceipt } from "@/lib/format";

export type ReceiptsFilter = {
  q?: string;
  kind?: string;
  payment?: string;
  from?: string;
  to?: string;
};

export type ReceiptRow = {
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

export const BREAKDOWN_COLUMNS = [
  { id: "cash", label: "Cash" },
  { id: "wish", label: "Wish" },
  { id: "credit", label: "Credit" },
  { id: "other", label: "Other" },
] as const;

export const BREAKDOWN_ROWS = [
  { id: "sales", label: "Sales" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "services", label: "Services" },
  { id: "purchases", label: "Purchases" },
] as const;

export type BreakdownColumn = (typeof BREAKDOWN_COLUMNS)[number]["id"];
export type BreakdownRow = (typeof BREAKDOWN_ROWS)[number]["id"];
export type PaymentBreakdown = Record<BreakdownRow, Record<BreakdownColumn, number>>;

function paymentColumn(method: string): BreakdownColumn {
  if (method === "CASH") return "cash";
  if (method === "WISH") return "wish";
  if (method === "CREDIT") return "credit";
  return "other";
}

function emptyBreakdown(): PaymentBreakdown {
  const row = () => ({ cash: 0, wish: 0, credit: 0, other: 0 });
  return { sales: row(), subscriptions: row(), services: row(), purchases: row() };
}

export function normalizeReceiptsFilter(filter: ReceiptsFilter) {
  return {
    query: (filter.q ?? "").trim(),
    kind:
      filter.kind === "sales" || filter.kind === "purchases"
        ? filter.kind
        : ("all" as "all" | "sales" | "purchases"),
    payment: filter.payment ?? "all",
    from: filter.from ?? "",
    to: filter.to ?? "",
  };
}

function dateRange(from?: string, to?: string) {
  if (!from && !to) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (from) range.gte = new Date(from);
  if (to) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    range.lte = end;
  }
  return range;
}

/** Sales + purchase receipts matching the Receipts page filters, with analysis totals. */
export async function loadAccountingReceipts(accountId: string, filter: ReceiptsFilter) {
  const { query, kind, payment } = normalizeReceiptsFilter(filter);
  const range = dateRange(filter.from, filter.to);

  const matchingUserIds = query
    ? (
        await prisma.user.findMany({
          where: {
            accountId,
            isDeleted: false,
            OR: [
              { displayName: { contains: query, mode: "insensitive" } },
              { username: { contains: query, mode: "insensitive" } },
            ],
          },
          select: { id: true },
        })
      ).map((u) => u.id)
    : [];

  const salesWhere: Prisma.SalesInvoiceWhereInput = {
    accountId,
    isDeleted: false,
    paymentMethod: { in: ["CASH", "CREDIT", "WISH", "CARD", "BANK_TRANSFER", "MIXED", "OTHER"] },
  };
  if (query) {
    salesWhere.OR = [
      { invoiceNumber: { contains: query, mode: "insensitive" } },
      { customer: { name: { contains: query, mode: "insensitive" } } },
      { cashierUser: { displayName: { contains: query, mode: "insensitive" } } },
      { cashierUser: { username: { contains: query, mode: "insensitive" } } },
    ];
  }
  if (range) salesWhere.invoiceDate = range;
  if (payment === "PAY_OFF") {
    salesWhere.paymentMethod = "OTHER";
  } else if (payment !== "all") {
    salesWhere.paymentMethod = payment as Prisma.EnumPaymentMethodFilter["equals"];
  }

  const purchaseWhere: Prisma.PurchaseInvoiceWhereInput = { accountId, isDeleted: false };
  if (query) {
    purchaseWhere.OR = [
      { invoiceNumber: { contains: query, mode: "insensitive" } },
      { supplier: { name: { contains: query, mode: "insensitive" } } },
      ...(matchingUserIds.length > 0 ? [{ createdBy: { in: matchingUserIds } }] : []),
    ];
  }
  if (range) purchaseWhere.invoiceDate = range;
  if (payment !== "all" && payment !== "PAY_OFF") {
    purchaseWhere.paymentMethod = payment as Prisma.EnumPaymentMethodFilter["equals"];
  }

  const showSales = kind !== "purchases";
  const showPurchases = kind !== "sales" && payment !== "PAY_OFF";

  const [salesRaw, purchases] = await Promise.all([
    showSales
      ? prisma.salesInvoice.findMany({
          where: salesWhere,
          include: {
            customer: { select: { name: true } },
            details: {
              where: { isDeleted: false },
              select: {
                id: true,
                itemId: true,
                serviceId: true,
                subscriptionId: true,
                itemSku: true,
                quantity: true,
                unitCost: true,
                lineTotal: true,
              },
            },
          },
          orderBy: { invoiceDate: "desc" },
        })
      : Promise.resolve([]),
    showPurchases
      ? prisma.purchaseInvoice.findMany({
          where: purchaseWhere,
          include: { supplier: { select: { name: true } } },
          orderBy: { invoiceDate: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const isPayOffInvoice = (r: (typeof salesRaw)[number]) =>
    isBalancePayOffReceipt(r.notes) || r.details.some((d) => d.itemSku === "PAYOFF");

  const sales =
    payment === "PAY_OFF"
      ? salesRaw.filter(isPayOffInvoice)
      : payment === "OTHER"
        ? salesRaw.filter((r) => !isPayOffInvoice(r))
        : salesRaw;

  const regularSales = sales.filter((r) => !isPayOffInvoice(r));

  const rows: ReceiptRow[] = [
    ...sales.map((r) => ({
      key: `sale-${r.id}`,
      id: r.id,
      kind: "sale" as const,
      href: `/app/home?receipt=${r.id}`,
      invoiceNumber: r.invoiceNumber,
      date: r.invoiceDate.toISOString(),
      party: r.customer?.name ?? "—",
      type: isPayOffInvoice(r) ? "Pay Off" : r.isSubscription ? "Subscription" : "Sale",
      payment: formatPaymentMethod(r.paymentMethod, r.notes),
      total: Number(r.totalAmount),
    })),
    ...purchases.map((p) => ({
      key: `purchase-${p.id}`,
      id: p.id,
      kind: "purchase" as const,
      href: `/app/accounting/purchases?receipt=${p.id}`,
      invoiceNumber: p.invoiceNumber,
      date: p.invoiceDate.toISOString(),
      party: p.supplier?.name ?? "—",
      type: "Purchase",
      payment: formatPaymentMethod(p.paymentMethod),
      total: Number(p.totalAmount),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const salesTotal = regularSales.reduce((sum, r) => sum + Number(r.totalAmount), 0);
  const purchasesTotal = purchases.reduce((sum, p) => sum + Number(p.totalAmount), 0);
  const salesProfit = await computeSalesProfit(
    accountId,
    regularSales.flatMap((r) =>
      r.details.map((d) => ({
        id: d.id,
        itemId: d.itemId,
        quantity: Number(d.quantity),
        unitCost: Number(d.unitCost),
        lineTotal: Number(d.lineTotal),
      })),
    ),
  );

  const breakdown = emptyBreakdown();
  for (const r of regularSales) {
    const column = paymentColumn(r.paymentMethod);
    const invoiceTotal = Number(r.totalAmount);
    const lineSum = r.details.reduce((sum, d) => sum + Number(d.lineTotal), 0);
    if (lineSum === 0) {
      breakdown[r.isSubscription ? "subscriptions" : "sales"][column] += invoiceTotal;
      continue;
    }
    // Spread the invoice total over its lines so each receipt adds up to what was charged.
    const scale = invoiceTotal / lineSum;
    for (const d of r.details) {
      const category: BreakdownRow = d.subscriptionId
        ? "subscriptions"
        : d.serviceId
          ? "services"
          : "sales";
      breakdown[category][column] += Number(d.lineTotal) * scale;
    }
  }
  for (const p of purchases) {
    breakdown.purchases[paymentColumn(p.paymentMethod)] += Number(p.totalAmount);
  }

  return {
    rows,
    analysis: {
      count: sales.length + purchases.length,
      salesTotal,
      salesProfit,
      purchasesTotal,
      grossProfit: salesProfit - purchasesTotal,
    },
    breakdown,
  };
}
