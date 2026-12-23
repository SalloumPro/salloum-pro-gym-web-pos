import { PageHeader } from "@/components/page-header";
import { PosCart } from "@/components/pos-cart";
import { getAccountFeatures } from "@/lib/account-features";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

const RECEIPT_LIMITS = new Set([10, 20, 30, 50, 100]);

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ limit?: string; receipt?: string }>;
}) {
  const session = await requireSession();
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const parsedLimit = Number(sp.limit ?? 20);
  const receiptLimit = RECEIPT_LIMITS.has(parsedLimit) ? parsedLimit : 20;
  const receiptId = (sp.receipt ?? "").trim();

  const features = await getAccountFeatures(accountId);
  const nearExpiryDays = features.nearExpiryDays;

  const [recentSales, expiring, customers, items, services, subscriptions, editingInvoice] =
    await Promise.all([
      prisma.salesInvoice.findMany({
        where: {
          accountId,
          isDeleted: false,
          // Cash / credit / wish sales only (pay-offs are stored as OTHER).
          paymentMethod: { in: ["CASH", "CREDIT", "WISH"] },
        },
        orderBy: { invoiceDate: "desc" },
        take: receiptLimit,
        include: { customer: true },
      }),
      prisma.customer.findMany({
        where: {
          accountId,
          isDeleted: false,
          isActive: true,
          subscriptionExpiryDate: {
            lte: new Date(Date.now() + nearExpiryDays * 24 * 60 * 60 * 1000),
            gte: new Date(),
          },
        },
        orderBy: { subscriptionExpiryDate: "asc" },
        take: 50,
      }),
      prisma.customer.findMany({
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
          salePrice: true,
          sku: true,
          barcode: true,
          barcodes: {
            where: { isDeleted: false },
            select: { barcode: true },
          },
        },
      }),
      prisma.service.findMany({
        where: { accountId, isDeleted: false, isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, salePrice: true, code: true },
      }),
      prisma.subscription.findMany({
        where: { accountId, isDeleted: false, isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          salePrice: true,
          code: true,
          durationDays: true,
          durationUnit: true,
        },
      }),
      receiptId
        ? prisma.salesInvoice.findFirst({
            where: { id: receiptId, accountId, isDeleted: false },
            include: {
              details: { where: { isDeleted: false }, orderBy: { lineNumber: "asc" } },
            },
          })
        : Promise.resolve(null),
    ]);

  const editingIsPayOff =
    !!editingInvoice &&
    (editingInvoice.notes === "Balance pay off" ||
      editingInvoice.details.some((d) => d.itemSku === "PAYOFF"));

  const editingReceipt = editingInvoice
    ? {
        id: editingInvoice.id,
        invoiceNumber: editingInvoice.invoiceNumber,
        invoiceDate: editingInvoice.invoiceDate.toISOString(),
        customerId: editingInvoice.customerId,
        paymentMethod: editingIsPayOff ? "PAY_OFF" : editingInvoice.paymentMethod,
        lines: editingInvoice.details
          .map((d) => ({
            kind: (d.itemId
              ? "item"
              : d.serviceId
                ? "service"
                : d.subscriptionId
                  ? "subscription"
                  : "other") as "item" | "service" | "subscription" | "other",
            id: d.itemId ?? d.serviceId ?? d.subscriptionId ?? d.id,
            name: d.itemName,
            quantity: Math.max(0.01, Number(d.quantity) || 1),
            unitPrice: Number(d.unitPrice),
          }))
          .filter((l) => l.kind === "other" || Boolean(l.id)),
      }
    : null;

  return (
    <div>
      <PageHeader
        title="Sport Clubs Management System"
        description="Centralized Management for Every Club Operation."
      />

      <div className="space-y-4 sm:space-y-6">
        <PosCart
          customers={customers}
          items={items.map((i) => ({
            id: i.id,
            name: i.name,
            salePrice: Number(i.salePrice),
            code: i.sku,
            barcodes: [
              ...new Set(
                [i.barcode, ...i.barcodes.map((b) => b.barcode)]
                  .map((b) => b?.trim())
                  .filter((b): b is string => Boolean(b)),
              ),
            ],
          }))}
          services={services.map((s) => ({
            id: s.id,
            name: s.name,
            salePrice: Number(s.salePrice),
            code: s.code,
          }))}
          subscriptions={subscriptions.map((s) => ({
            id: s.id,
            name: s.name,
            salePrice: Number(s.salePrice),
            code: s.code,
            durationDays: s.durationDays,
            durationUnit: s.durationUnit,
          }))}
          recentReceipts={recentSales.map((sale) => ({
            id: sale.id,
            invoiceNumber: sale.invoiceNumber,
            invoiceDate: sale.invoiceDate.toISOString(),
            paymentMethod: sale.paymentMethod,
            notes: sale.notes,
            totalAmount: Number(sale.totalAmount),
            customerName: sale.customer?.name ?? null,
          }))}
          receiptLimit={receiptLimit}
          expiringMemberships={expiring.map((c) => ({
            id: c.id,
            name: c.name,
            subscriptionName: c.subscriptionName,
            subscriptionExpiryDate: c.subscriptionExpiryDate?.toISOString() ?? null,
          }))}
          nearExpiryDays={nearExpiryDays}
          editingReceipt={editingReceipt}
          defaultTab={
            features.homeDefaultTab === "items"
              ? "item"
              : features.homeDefaultTab === "services"
                ? "service"
                : features.homeDefaultTab === "other"
                  ? "other"
                  : "subscription"
          }
          showCustomers={features.homeShowCustomers}
          showItems={features.homeShowItems}
          showServices={features.homeShowServices}
          showSubscriptions={features.homeShowSubscriptions}
          currencyCode={features.currencyCode}
          otherCurrencyCode={features.otherCurrencyCode}
          currencyExchangeRate={features.currencyExchangeRate}
          currencyExchangeOperation={features.currencyExchangeOperation}
        />
      </div>
    </div>
  );
}
