import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { PrintButton } from "@/components/print-button";
import { ReportPrintShell } from "@/components/report-print-chrome";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate, money } from "@/lib/format";
import {
  getStoreReportBranding,
  compactReportFilters,
  reportActiveFilter,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import { Prisma } from "@prisma/client";

export default async function CustomersReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; active?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const from = sp.from ? new Date(sp.from) : null;
  const to = sp.to ? new Date(sp.to) : null;
  const active = sp.active ?? "all";

  const where: Prisma.CustomerWhereInput = { accountId, isDeleted: false };
  if (active === "yes") where.isActive = true;
  if (active === "no") where.isActive = false;
  if (from || to) {
    where.createdAt = {};
    if (from && !Number.isNaN(from.getTime())) where.createdAt.gte = from;
    if (to && !Number.isNaN(to.getTime())) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [customers, branding] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { name: "asc" },
    }),
    getStoreReportBranding(accountId),
  ]);

  const now = new Date();
  const activeMembers = customers.filter(
    (c) => c.currentSubscriptionId && c.subscriptionExpiryDate && c.subscriptionExpiryDate >= now,
  ).length;
  const totalBalance = customers.reduce((s, c) => s + Number(c.balance), 0);
  const filters = compactReportFilters(
    ...reportDateRangeFilters(sp.from, sp.to),
    reportActiveFilter(active),
  );

  return (
    <div>
      <PageHeader
        title="Customers report"
        description="Printable member listing with filters."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href="/app/customers">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
          </div>
        }
      />

      <form className="no-print mb-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-4">
        <Input name="from" type="date" defaultValue={sp.from ?? ""} />
        <Input name="to" type="date" defaultValue={sp.to ?? ""} />
        <Select name="active" defaultValue={active}>
          <option value="all">All statuses</option>
          <option value="yes">Active</option>
          <option value="no">Inactive</option>
        </Select>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <ReportPrintShell title="Customers report" filters={filters} branding={branding}>
        <DataTable
          columns={["Code", "Name", "Phone", "Age", "Plan", "Expiry", "Balance", "Active"]}
          empty={customers.length === 0}
        >
          {customers.map((c) => (
            <Tr key={c.id}>
              <Td className="font-mono text-xs">{c.code}</Td>
              <Td className="font-medium">{c.name}</Td>
              <Td>{c.phone ?? "—"}</Td>
              <Td>{c.age ?? "—"}</Td>
              <Td>{c.subscriptionName ?? "—"}</Td>
              <Td>{formatDate(c.subscriptionExpiryDate)}</Td>
              <Td>{money(c.balance)}</Td>
              <Td>{c.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Customers", value: customers.length },
            { label: "Live memberships", value: activeMembers },
            { label: "Balance total", value: money(totalBalance) },
            {
              label: "Inactive",
              value: customers.filter((c) => !c.isActive).length,
            },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
