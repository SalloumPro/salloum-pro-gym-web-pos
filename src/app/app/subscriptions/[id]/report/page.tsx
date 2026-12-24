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
  hasLiveMembership,
  membershipExpiryLabel,
  money,
} from "@/lib/format";
import { getStoreReportBranding } from "@/lib/store-branding";

const NEAR_EXPIRY_DAYS = 7;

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

function customerStatusLabel(
  expiryDate: Date | null,
  isUnsubscribed: boolean,
  sessionsLeft: number | null,
) {
  const now = new Date();
  const nearCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  if (isUnsubscribed) return "Unsubscribed";
  if (sessionsLeft != null) {
    if (sessionsLeft <= 0) return "Unsubscribed";
    return sessionsLeft <= 2 ? "Near expiry" : "Subscribed";
  }
  if (!expiryDate || expiryDate < now) return "Unsubscribed";
  if (expiryDate <= nearCutoff) return "Near expiry";
  return "Subscribed";
}

function durationLabel(durationDays: number, durationUnit: string) {
  const unit = durationUnit.toLowerCase();
  const plural = durationDays === 1 ? unit : `${unit}s`;
  return `${durationDays} ${plural.charAt(0).toUpperCase()}${plural.slice(1)}`;
}

export default async function SubscriptionPlanReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.subscriptionsData);
  const accountId = session.user.accountId;
  const { id } = await params;

  const salesWhere = {
    accountId,
    subscriptionId: id,
    isDeleted: false,
    salesInvoice: { isDeleted: false },
  } as const;

  const [plan, receipts, branding] = await Promise.all([
    prisma.subscription.findFirst({
      where: { id, accountId, isDeleted: false },
      include: {
        category: { select: { name: true } },
        customersCurrent: {
          where: { isDeleted: false },
          orderBy: { name: "asc" },
        },
      },
    }),
    prisma.salesDetail.findMany({
      where: salesWhere,
      orderBy: { createdAt: "desc" },
      include: {
        salesInvoice: {
          include: {
            customer: { select: { id: true, name: true } },
          },
        },
      },
    }),
    getStoreReportBranding(accountId),
  ]);

  if (!plan) notFound();

  const now = new Date();
  const nearExpiryCutoff = new Date(
    now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
  );
  const customers = plan.customersCurrent;
  const subscribedCount = customers.filter((c) => hasLiveMembership(c, now)).length;
  const nearExpiryCount = customers.filter((c) => {
    if (!hasLiveMembership(c, now)) return false;
    if (c.subscriptionSessionsLeft != null) return c.subscriptionSessionsLeft <= 2;
    return c.subscriptionExpiryDate != null && c.subscriptionExpiryDate <= nearExpiryCutoff;
  }).length;
  const unsubscribedCount = customers.length - subscribedCount;
  const salesTotal = receipts.reduce((sum, r) => sum + Number(r.lineTotal), 0);

  const overviewFields = [
    { label: "Code", value: plan.code },
    { label: "Category", value: plan.category?.name ?? "—" },
    { label: "Status", value: plan.isActive ? "Active" : "Inactive" },
  ];

  const pricingFields = [
    plan.planType === "SESSIONS"
      ? { label: "Sessions", value: String(plan.sessionsCount) }
      : { label: "Duration", value: durationLabel(plan.durationDays, plan.durationUnit) },
    { label: "Sale price", value: money(plan.salePrice) },
    { label: "Unit", value: plan.unitName },
  ];

  const filters = [`Plan: ${plan.name}`];

  return (
    <div>
      <PageHeader
        title="Subscription plan report"
        description={`Export template for ${plan.name}.`}
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton label="Export PDF" />
            <Link href={`/app/subscriptions/${plan.id}`}>
              <Button variant="outline" icon={<IconArrowLeft />}>Back to plan</Button>
            </Link>
          </div>
        }
      />

      <ReportPrintShell
        title="Subscription plan"
        filters={filters}
        branding={branding}
      >
        <ReportSection title="Subscription data">
          <div className="customer-profile-template overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]">
            <div className="relative overflow-hidden border-b border-[var(--line)] bg-[linear-gradient(135deg,var(--surface-2)_0%,var(--surface)_55%,var(--brand-soft)_100%)] px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--ink-faint)] uppercase">
                    Membership plan
                  </p>
                  <h4 className="mt-1 break-words font-[family-name:var(--font-display)] text-2xl tracking-tight text-[var(--ink)] sm:text-3xl">
                    {plan.name}
                  </h4>
                </div>
                <div
                  className={`shrink-0 rounded-none px-3 py-1 text-xs font-semibold ${
                    plan.isActive
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--ink-muted)]"
                  }`}
                >
                  {plan.isActive ? "Active" : "Inactive"}
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-6 sm:p-6">
              <ProfileFieldGroup title="Overview" fields={overviewFields} />
              <ProfileFieldGroup title="Pricing" fields={pricingFields} />
            </div>
          </div>
        </ReportSection>

        <ReportSection title="Customers on this plan">
          <DataTable
            columns={["Fullname", "Phone", "Status", "Expiry", "Active"]}
            empty={customers.length === 0}
          >
            {customers.map((c) => (
              <Tr key={c.id}>
                <Td wrap className="font-medium">
                  {c.name}
                </Td>
                <Td>{c.phone ?? "—"}</Td>
                <Td>
                  {customerStatusLabel(
                    c.subscriptionExpiryDate,
                    c.isUnsubscribed,
                    c.subscriptionSessionsLeft,
                  )}
                </Td>
                <Td>{membershipExpiryLabel(c)}</Td>
                <Td>{c.isActive ? "Yes" : "No"}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <ReportSection title="Receipts">
          <DataTable
            columns={["Receipt #", "Date", "Customer", "Payment", "Total"]}
            empty={receipts.length === 0}
          >
            {receipts.map((d) => (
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
                <Td>{money(d.lineTotal)}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Customers", value: customers.length },
            { label: "Subscribed", value: subscribedCount },
            { label: "Near expiry", value: nearExpiryCount },
            { label: "Unsubscribed", value: unsubscribedCount },
            { label: "Sales", value: money(salesTotal) },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
