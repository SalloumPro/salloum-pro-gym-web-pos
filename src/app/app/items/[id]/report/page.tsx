import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { PrintButton } from "@/components/print-button";
import { ReportPrintShell } from "@/components/report-print-chrome";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDate,
  formatDateTime,
  formatPaymentMethod,
  money,
} from "@/lib/format";
import { getStoreReportBranding } from "@/lib/store-branding";

function ReportSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 font-[family-name:var(--font-display)] text-base text-[var(--ink)] sm:text-lg">
        {title}
      </h3>
      {children}
    </section>
  );
}

function ProfileFieldGroup({
  title,
  fields,
}: {
  title: string;
  fields: { label: string; value: string }[];
}) {
  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-faint)] uppercase">
        {title}
      </p>
      <dl className="space-y-2.5">
        {fields.map((field) => (
          <div key={field.label}>
            <dt className="text-[11px] text-[var(--ink-muted)]">{field.label}</dt>
            <dd className="mt-0.5 break-words text-sm font-medium text-[var(--ink)]">
              {field.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default async function ItemReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.itemsData);
  const accountId = session.user.accountId;
  const { id } = await params;

  const salesWhere = {
    accountId,
    itemId: id,
    isDeleted: false,
    salesInvoice: { isDeleted: false },
  } as const;

  const purchaseWhere = {
    accountId,
    itemId: id,
    isDeleted: false,
    purchaseInvoice: { isDeleted: false },
  } as const;

  const [item, salesReceipts, purchaseDetails, branding] = await Promise.all([
    prisma.item.findFirst({
      where: { id, accountId, isDeleted: false },
      include: {
        category: { select: { name: true } },
        barcodes: { where: { isDeleted: false } },
      },
    }),
    prisma.salesDetail.findMany({
      where: salesWhere,
      orderBy: { createdAt: "desc" },
      include: {
        salesInvoice: {
          include: {
            customer: { select: { name: true } },
          },
        },
      },
    }),
    prisma.purchaseDetail.findMany({
      where: purchaseWhere,
      orderBy: { createdAt: "desc" },
      include: { purchaseInvoice: true },
    }),
    getStoreReportBranding(accountId),
  ]);

  if (!item) notFound();

  const salesTotal = salesReceipts.reduce((sum, r) => sum + Number(r.lineTotal), 0);
  const purchaseTotal = purchaseDetails.reduce(
    (sum, r) => sum + Number(r.lineTotal),
    0,
  );
  const barcodeLabel = item.barcodes.length
    ? item.barcodes.map((b) => b.barcode).join(", ")
    : item.barcode ?? "—";

  const overviewFields = [
    { label: "SKU", value: item.sku },
    { label: "Category", value: item.category?.name ?? "—" },
    { label: "Status", value: item.isActive ? "Active" : "Inactive" },
  ];

  const pricingFields = [
    { label: "Unit", value: item.unitName },
    { label: "Sale price", value: money(item.salePrice) },
    { label: "Barcodes", value: barcodeLabel },
    {
      label: "Stock",
      value: item.trackStock ? String(Number(item.stockQuantity)) : "—",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Item report"
        description={`Export template for ${item.name}.`}
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton label="Export PDF" />
            <Link href={`/app/items/${item.id}`}>
              <Button variant="outline" icon={<IconArrowLeft />}>Back to item</Button>
            </Link>
          </div>
        }
      />

      <ReportPrintShell
        title="Item profile"
        filters={[`Item: ${item.name}`]}
        branding={branding}
      >
        <ReportSection title="Item data">
          <div className="customer-profile-template overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]">
            <div className="relative overflow-hidden border-b border-[var(--line)] bg-[linear-gradient(135deg,var(--surface-2)_0%,var(--surface)_55%,var(--brand-soft)_100%)] px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--ink-faint)] uppercase">
                    Catalog item
                  </p>
                  <h4 className="mt-1 break-words font-[family-name:var(--font-display)] text-2xl tracking-tight text-[var(--ink)] sm:text-3xl">
                    {item.name}
                  </h4>
                </div>
                <div
                  className={`shrink-0 rounded-none px-3 py-1 text-xs font-semibold ${
                    item.isActive
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--ink-muted)]"
                  }`}
                >
                  {item.isActive ? "Active" : "Inactive"}
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-6 sm:p-6">
              <ProfileFieldGroup title="Overview" fields={overviewFields} />
              <ProfileFieldGroup title="Pricing & stock" fields={pricingFields} />
            </div>
          </div>
        </ReportSection>

        <ReportSection title="Sales receipts">
          <DataTable
            columns={["Receipt #", "Date", "Customer", "Payment", "Qty", "Total"]}
            empty={salesReceipts.length === 0}
          >
            {salesReceipts.map((d) => (
              <Tr key={d.id}>
                <Td className="font-mono text-xs">{d.salesInvoice.invoiceNumber}</Td>
                <Td>{formatDateTime(d.salesInvoice.invoiceDate)}</Td>
                <Td wrap className="font-medium">
                  {d.salesInvoice.customer?.name ?? "—"}
                </Td>
                <Td>
                  {formatPaymentMethod(
                    d.salesInvoice.paymentMethod,
                    d.salesInvoice.notes,
                  )}
                </Td>
                <Td>{Number(d.quantity)}</Td>
                <Td>{money(d.lineTotal)}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <ReportSection title="Purchases">
          <DataTable
            columns={["Purchase #", "Date", "Qty", "Total"]}
            empty={purchaseDetails.length === 0}
          >
            {purchaseDetails.map((d) => (
              <Tr key={d.id}>
                <Td className="font-mono text-xs">{d.purchaseInvoice.invoiceNumber}</Td>
                <Td>{formatDate(d.purchaseInvoice.invoiceDate)}</Td>
                <Td>{Number(d.quantity)}</Td>
                <Td>{money(d.lineTotal)}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Sales", value: money(salesTotal) },
            { label: "Purchases", value: money(purchaseTotal) },
            {
              label: "Stock",
              value: item.trackStock ? String(Number(item.stockQuantity)) : "—",
            },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
