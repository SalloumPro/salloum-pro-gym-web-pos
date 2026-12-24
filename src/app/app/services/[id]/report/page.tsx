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

export default async function ServiceReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.servicesData);
  const accountId = session.user.accountId;
  const { id } = await params;

  const salesWhere = {
    accountId,
    serviceId: id,
    isDeleted: false,
    salesInvoice: { isDeleted: false },
  } as const;

  const [service, salesReceipts, branding] = await Promise.all([
    prisma.service.findFirst({
      where: { id, accountId, isDeleted: false },
      include: { category: { select: { name: true } } },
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
    getStoreReportBranding(accountId),
  ]);

  if (!service) notFound();

  const salesTotal = salesReceipts.reduce((sum, r) => sum + Number(r.lineTotal), 0);

  const overviewFields = [
    { label: "Code", value: service.code },
    { label: "Category", value: service.category?.name ?? "—" },
    { label: "Status", value: service.isActive ? "Active" : "Inactive" },
  ];

  const pricingFields = [
    { label: "Cost", value: money(service.costPrice) },
    { label: "Sale price", value: money(service.salePrice) },
    { label: "Unit", value: service.unitName },
  ];

  return (
    <div>
      <PageHeader
        title="Service report"
        description={`Export template for ${service.name}.`}
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton label="Export PDF" />
            <Link href={`/app/services/${service.id}`}>
              <Button variant="outline" icon={<IconArrowLeft />}>Back to service</Button>
            </Link>
          </div>
        }
      />

      <ReportPrintShell
        title="Service profile"
        filters={[`Service: ${service.name}`]}
        branding={branding}
      >
        <ReportSection title="Service data">
          <div className="customer-profile-template overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]">
            <div className="relative overflow-hidden border-b border-[var(--line)] bg-[linear-gradient(135deg,var(--surface-2)_0%,var(--surface)_55%,var(--brand-soft)_100%)] px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--ink-faint)] uppercase">
                    Billable service
                  </p>
                  <h4 className="mt-1 break-words font-[family-name:var(--font-display)] text-2xl tracking-tight text-[var(--ink)] sm:text-3xl">
                    {service.name}
                  </h4>
                </div>
                <div
                  className={`shrink-0 rounded-none px-3 py-1 text-xs font-semibold ${
                    service.isActive
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--ink-muted)]"
                  }`}
                >
                  {service.isActive ? "Active" : "Inactive"}
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-6 sm:p-6">
              <ProfileFieldGroup title="Overview" fields={overviewFields} />
              <ProfileFieldGroup title="Pricing" fields={pricingFields} />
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

        <SummaryStrip
          variant="table"
          items={[
            { label: "Sales", value: money(salesTotal) },
            { label: "Cost", value: money(service.costPrice) },
            { label: "Sale price", value: money(service.salePrice) },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
