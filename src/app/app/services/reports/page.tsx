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
import { money } from "@/lib/format";
import {
  getStoreReportBranding,
  compactReportFilters,
  reportActiveFilter,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import { Prisma } from "@prisma/client";

export default async function ServicesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; active?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.servicesData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const active = sp.active ?? "all";

  const where: Prisma.ServiceWhereInput = { accountId, isDeleted: false };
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

  const [services, branding] = await Promise.all([
    prisma.service.findMany({
      where,
      orderBy: { name: "asc" },
      include: { category: { select: { name: true } } },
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
        title="Services report"
        description="Printable services listing."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href="/app/services">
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

      <ReportPrintShell title="Services report" filters={filters} branding={branding}>
        <DataTable
          columns={["Description", "Category", "Cost", "Sale", "Active"]}
          empty={services.length === 0}
        >
          {services.map((s) => (
            <Tr key={s.id}>
              <Td wrap className="font-medium">
                {s.name}
              </Td>
              <Td wrap>{s.category?.name ?? "—"}</Td>
              <Td>{money(s.costPrice)}</Td>
              <Td>{money(s.salePrice)}</Td>
              <Td>{s.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Services", value: services.length },
            { label: "Active", value: services.filter((s) => s.isActive).length },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
