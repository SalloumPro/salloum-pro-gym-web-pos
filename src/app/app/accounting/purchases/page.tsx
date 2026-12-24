import { PageHeader } from "@/components/page-header";
import { PurchaseCart } from "@/components/purchase-cart";
import { getAccountFeatures } from "@/lib/account-features";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";

const RECEIPT_LIMITS = new Set([10, 20, 30, 50, 100]);
const BALANCE_PAYOFF_NOTES = "Balance pay off";

export default async function PurchasesPage({
  searchParams,
}: {
  searchParams: Promise<{ limit?: string; receipt?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.addPurchases);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const parsedLimit = Number(sp.limit ?? 20);
  const receiptLimit = RECEIPT_LIMITS.has(parsedLimit) ? parsedLimit : 20;
  const receiptId = (sp.receipt ?? "").trim();

  const [
    features,
    recentPurchases,
    recentPayOffs,
    suppliers,
    items,
    editingInvoice,
  ] = await Promise.all([
    getAccountFeatures(accountId),
    prisma.purchaseInvoice.findMany({
      where: { accountId, isDeleted: false },
      orderBy: { invoiceDate: "desc" },
      take: receiptLimit,
      include: { supplier: { select: { name: true } } },
    }),
    prisma.salesInvoice.findMany({
      where: {
        accountId,
        isDeleted: false,
        OR: [
          { notes: BALANCE_PAYOFF_NOTES },
          { details: { some: { itemSku: "PAYOFF", isDeleted: false } } },
        ],
      },
      orderBy: { invoiceDate: "desc" },
      take: receiptLimit,
      include: { customer: { select: { name: true } } },
    }),
    prisma.supplier.findMany({
      where: { accountId, isDeleted: false, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
    prisma.item.findMany({
      where: { accountId, isDeleted: false, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        costPrice: true,
        sku: true,
        barcode: true,
        barcodes: { where: { isDeleted: false }, select: { barcode: true } },
      },
    }),
    receiptId
      ? prisma.purchaseInvoice.findFirst({
          where: { id: receiptId, accountId, isDeleted: false },
          include: {
            details: {
              where: { isDeleted: false },
              orderBy: { lineNumber: "asc" },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const editingReceipt = editingInvoice
    ? {
        id: editingInvoice.id,
        invoiceNumber: editingInvoice.invoiceNumber,
        invoiceDate: editingInvoice.invoiceDate.toISOString(),
        supplierId: editingInvoice.supplierId,
        paymentMethod: editingInvoice.paymentMethod,
        lines: editingInvoice.details.map((d) => ({
          kind: (d.itemId ? "item" : "other") as "item" | "other",
          id: d.itemId ?? d.id,
          name: d.itemName,
          quantity: Math.max(0.01, Number(d.quantity) || 1),
          unitCost: Number(d.unitCost),
        })),
      }
    : null;

  return (
    <div>
      <PageHeader
        title="Accounting · Purchases"
        description="Create and edit purchase receipts."
      />

      <PurchaseCart
        suppliers={suppliers}
        items={items.map((i) => ({
          id: i.id,
          name: i.name,
          costPrice: Number(i.costPrice),
          code: i.sku,
          barcodes: [
            ...new Set(
              [i.barcode, ...i.barcodes.map((b) => b.barcode)]
                .map((b) => b?.trim())
                .filter((b): b is string => Boolean(b)),
            ),
          ],
        }))}
        recentReceipts={[
          ...recentPurchases.map((p) => ({
            id: p.id,
            invoiceNumber: p.invoiceNumber,
            invoiceDate: p.invoiceDate.toISOString(),
            paymentMethod: p.paymentMethod,
            totalAmount: Number(p.totalAmount),
            supplierName: p.supplier?.name ?? null,
          })),
          ...recentPayOffs.map((s) => ({
            id: s.id,
            invoiceNumber: s.invoiceNumber,
            invoiceDate: s.invoiceDate.toISOString(),
            paymentMethod: s.paymentMethod,
            totalAmount: Number(s.totalAmount),
            supplierName: s.customer?.name ?? null,
            isPayOff: true,
          })),
        ]
          .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))
          .slice(0, receiptLimit)}
        receiptLimit={receiptLimit}
        editingReceipt={editingReceipt}
        currencyCode={features.currencyCode}
        otherCurrencyCode={features.otherCurrencyCode}
        currencyExchangeRate={features.currencyExchangeRate}
        currencyExchangeOperation={features.currencyExchangeOperation}
      />
    </div>
  );
}
