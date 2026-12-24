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
import {
  getStoreReportBranding,
  compactReportFilters,
  reportActiveFilter,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import { money } from "@/lib/format";
import { Prisma } from "@prisma/client";

export default async function SubscriptionsReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; active?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.subscriptionsData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const active = sp.active ?? "all";

  const where: Prisma.SubscriptionWhereInput = { accountId, isDeleted: false };
  if (active === "yes") where.isActive = true;
  if (active === "no") where.isActive = false;
  if (sp.from || sp.to) {
    where.createdAt = {};
    if (sp.from) where.createdAt.gte = new Date(sp.from);
    if (sp.to) {
      const end = new Date(sp.to);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [plans, branding] = await Promise.all([
    prisma.subscription.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        category: { select: { name: true } },
        _count: { select: { customersCurrent: true } },
      },
    }),
    getStoreReportBranding(accountId),
  ]);

  const filters = compactReportFilters(
    ...reportDateRangeFilters(sp.from, sp.to),
    reportActiveFilter(active),
  );

  return (
    <div>
      <PageHeader
        title="Subscriptions report"
        description="Printable membership plan listing."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href="/app/subscriptions">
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

      <ReportPrintShell title="Subscriptions report" filters={filters} branding={branding}>
        <DataTable
          columns={[
            "Description",
            "Category",
            "Duration",
            "Unit",
            "Sale",
            "Customers",
            "Active",
          ]}
          empty={plans.length === 0}
        >
          {plans.map((p) => (
            <Tr key={p.id}>
              <Td wrap className="font-medium">
                {p.name}
              </Td>
              <Td wrap>{p.category?.name ?? "—"}</Td>
              <Td>{p.durationDays}</Td>
              <Td>{p.durationUnit}</Td>
              <Td>{money(p.salePrice)}</Td>
              <Td>{p._count.customersCurrent}</Td>
              <Td>{p.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Plans", value: plans.length },
            {
              label: "Active",
              value: plans.filter((p) => p.isActive).length,
            },
            {
              label: "Assigned customers",
              value: plans.reduce((s, p) => s + p._count.customersCurrent, 0),
            },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
