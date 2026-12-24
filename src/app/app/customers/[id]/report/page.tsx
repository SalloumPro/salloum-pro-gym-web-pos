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
  hasLiveMembership,
  membershipExpiryLabel,
  money,
} from "@/lib/format";
import { subscriptionSessionsLeft } from "@/lib/attendance";
import { getStoreReportBranding } from "@/lib/store-branding";
import {
  parseReceiptSortKey,
  parseSubscriptionSortKey,
  sortCustomerReceipts,
  sortCustomerSubscriptions,
} from "@/lib/customer-profile-sort";

const NEAR_EXPIRY_DAYS = 7;

function formatGender(gender: string) {
  switch (gender) {
    case "MALE":
      return "Male";
    case "FEMALE":
      return "Female";
    default:
      return "—";
  }
}

function subscriptionStatusLabel(
  expiryDate: Date | null,
  isUnsubscribed: boolean,
  sessionsLeft: number | null,
) {
  const now = new Date();
  const nearCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  if (isUnsubscribed) return "Expired";
  if (sessionsLeft != null) {
    if (sessionsLeft <= 0) return "Expired";
    return sessionsLeft <= 2 ? "Near expiry" : "Current";
  }
  if (!expiryDate || expiryDate < now) return "Expired";
  if (expiryDate <= nearCutoff) return "Near expiry";
  return "Current";
}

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

export default async function CustomerProfileReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    subsSort?: string;
    receiptsSort?: string;
  }>;
}) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const accountId = session.user.accountId;
  const { id } = await params;
  const query = await searchParams;
  const subscriptionSort = parseSubscriptionSortKey(query.subsSort);
  const receiptsSort = parseReceiptSortKey(query.receiptsSort);

  const [customer, branding] = await Promise.all([
    prisma.customer.findFirst({
      where: { id, accountId, isDeleted: false },
      include: {
        customerGroup: { select: { name: true } },
        subscriptions: {
          where: { isDeleted: false },
          orderBy: { createdAt: "desc" },
          include: { _count: { select: { attendances: { where: { isDeleted: false } } } } },
        },
        salesInvoices: {
          where: { isDeleted: false },
          orderBy: { invoiceDate: "desc" },
        },
      },
    }),
    getStoreReportBranding(accountId),
  ]);

  if (!customer) notFound();

  const subscriptions = sortCustomerSubscriptions(
    customer.subscriptions.map((s) => ({ ...s, sessionsLeft: subscriptionSessionsLeft(s) })),
    subscriptionSort,
  );
  const salesInvoices = sortCustomerReceipts(
    customer.salesInvoices.map((inv) => ({
      ...inv,
      totalAmount: Number(inv.totalAmount),
    })),
    receiptsSort,
  );

  const receiptsTotal = salesInvoices.reduce(
    (sum, inv) => sum + inv.totalAmount,
    0,
  );
  const activeSubscriptions = subscriptions.filter((s) =>
    hasLiveMembership({
      isUnsubscribed: s.isUnsubscribed,
      subscriptionExpiryDate: s.expiryDate,
      subscriptionSessionsLeft: s.sessionsLeft,
    }),
  ).length;

  const filters = [`Customer: ${customer.name}`];

  const contactFields = [
    { label: "Phone", value: customer.phone ?? "—" },
    { label: "Email", value: customer.email ?? "—" },
    { label: "Address", value: customer.address ?? "—" },
    { label: "Group", value: customer.customerGroup?.name ?? "—" },
  ];

  const personalFields = [
    { label: "Age", value: customer.age != null ? String(customer.age) : "—" },
    { label: "Date of birth", value: formatDate(customer.dateOfBirth) },
    { label: "Gender", value: formatGender(customer.gender) },
    { label: "Member since", value: formatDate(customer.createdAt) },
  ];

  const accountFields = [
    { label: "Balance", value: money(customer.balance) },
    { label: "Credit limit", value: money(customer.creditLimit) },
    { label: "Current plan", value: customer.subscriptionName ?? "—" },
    { label: "Plan expiry", value: membershipExpiryLabel(customer) },
  ];

  return (
    <div>
      <PageHeader
        title="Customer profile report"
        description={`Export template for ${customer.name}.`}
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton label="Export PDF" />
            <Link href={`/app/customers/${customer.id}`}>
              <Button variant="outline" icon={<IconArrowLeft />}>Back to profile</Button>
            </Link>
          </div>
        }
      />

      <ReportPrintShell
        title="Customer profile"
        filters={filters}
        branding={branding}
      >
        <ReportSection title="Customer data">
          <div className="customer-profile-template overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]">
            <div className="relative overflow-hidden border-b border-[var(--line)] bg-[linear-gradient(135deg,var(--surface-2)_0%,var(--surface)_55%,var(--brand-soft)_100%)] px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--ink-faint)] uppercase">
                    Member profile
                  </p>
                  <h4 className="mt-1 break-words font-[family-name:var(--font-display)] text-2xl tracking-tight text-[var(--ink)] sm:text-3xl">
                    {customer.name}
                  </h4>
                </div>
                <div
                  className={`shrink-0 rounded-none px-3 py-1 text-xs font-semibold ${
                    customer.isActive
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--ink-muted)]"
                  }`}
                >
                  {customer.isActive ? "Active" : "Inactive"}
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-4 sm:grid-cols-3 sm:gap-6 sm:p-6">
              <ProfileFieldGroup title="Contact" fields={contactFields} />
              <ProfileFieldGroup title="Personal" fields={personalFields} />
              <ProfileFieldGroup title="Account" fields={accountFields} />
            </div>
          </div>
        </ReportSection>

        <ReportSection title="Subscriptions">
          <DataTable
            columns={["Plan", "Status", "Expiry", "Created"]}
            empty={subscriptions.length === 0}
          >
            {subscriptions.map((s) => (
              <Tr key={s.id}>
                <Td className="font-medium">{s.subscriptionName}</Td>
                <Td>{subscriptionStatusLabel(s.expiryDate, s.isUnsubscribed, s.sessionsLeft)}</Td>
                <Td>
                  {membershipExpiryLabel({
                    subscriptionExpiryDate: s.expiryDate,
                    subscriptionSessionsLeft: s.sessionsLeft,
                  })}
                </Td>
                <Td>{formatDateTime(s.createdAt)}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <ReportSection title="Sales receipts">
          <DataTable
            columns={["Receipt #", "Date", "Payment", "Total"]}
            empty={salesInvoices.length === 0}
          >
            {salesInvoices.map((inv) => (
              <Tr key={inv.id}>
                <Td className="font-mono text-xs">{inv.invoiceNumber}</Td>
                <Td>{formatDateTime(inv.invoiceDate)}</Td>
                <Td>{formatPaymentMethod(inv.paymentMethod, inv.notes)}</Td>
                <Td>{money(inv.totalAmount)}</Td>
              </Tr>
            ))}
          </DataTable>
        </ReportSection>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Subscriptions", value: subscriptions.length },
            { label: "Active plans", value: activeSubscriptions },
            { label: "Receipts", value: salesInvoices.length },
            { label: "Receipts total", value: money(receiptsTotal) },
            { label: "Balance", value: money(customer.balance) },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
