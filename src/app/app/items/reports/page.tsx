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
import { EXCLUDE_PAYOFF_RECEIPTS } from "@/lib/sales-receipts";
import {
  getStoreReportBranding,
  compactReportFilters,
  reportActiveFilter,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import { Prisma } from "@prisma/client";

export default async function ItemsReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; active?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.itemsData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const active = sp.active ?? "all";

  const where: Prisma.ItemWhereInput = { accountId, isDeleted: false };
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

  const [items, branding] = await Promise.all([
    prisma.item.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        category: { select: { name: true } },
        barcodes: { where: { isDeleted: false } },
      },
    }),
    getStoreReportBranding(accountId),
  ]);

  const itemIds = items.map((i) => i.id);
  const [purchasedAgg, soldAgg] =
    itemIds.length > 0
      ? await Promise.all([
          prisma.purchaseDetail.groupBy({
            by: ["itemId"],
            where: {
              accountId,
              isDeleted: false,
              itemId: { in: itemIds },
              purchaseInvoice: { isDeleted: false },
            },
            _sum: { quantity: true },
          }),
          prisma.salesDetail.groupBy({
            by: ["itemId"],
            where: {
              accountId,
              isDeleted: false,
              itemId: { in: itemIds },
              salesInvoice: { isDeleted: false, AND: [EXCLUDE_PAYOFF_RECEIPTS] },
            },
            _sum: { quantity: true },
          }),
        ])
      : [[], []];

  const stockByItem = new Map<string, number>();
  for (const row of purchasedAgg) {
    if (row.itemId) {
      stockByItem.set(row.itemId, (stockByItem.get(row.itemId) ?? 0) + Number(row._sum.quantity ?? 0));
    }
  }
  for (const row of soldAgg) {
    if (row.itemId) {
      stockByItem.set(row.itemId, (stockByItem.get(row.itemId) ?? 0) - Number(row._sum.quantity ?? 0));
    }
  }

  const filters = compactReportFilters(
    ...reportDateRangeFilters(sp.from, sp.to),
    reportActiveFilter(active),
  );

  return (
    <div>
      <PageHeader
        title="Items report"
        description="Printable item catalog."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href="/app/items">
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

      <ReportPrintShell title="Items report" filters={filters} branding={branding}>
        <DataTable
          columns={["Description", "Category", "Barcodes", "Stock", "Sale", "Active"]}
          empty={items.length === 0}
        >
          {items.map((i) => {
            const stock = Number((stockByItem.get(i.id) ?? 0).toFixed(4));
            return (
              <Tr key={i.id}>
                <Td wrap className="font-medium">
                  {i.name}
                </Td>
                <Td wrap>{i.category?.name ?? "—"}</Td>
                <Td wrap className="text-xs">
                  {i.barcodes.length
                    ? i.barcodes.map((b) => b.barcode).join(", ")
                    : i.barcode ?? "—"}
                </Td>
                <Td>{stock}</Td>
                <Td>{money(i.salePrice)}</Td>
                <Td>{i.isActive ? "Yes" : "No"}</Td>
              </Tr>
            );
          })}
        </DataTable>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Items", value: items.length },
            { label: "Active", value: items.filter((i) => i.isActive).length },
            {
              label: "With barcodes",
              value: items.filter((i) => i.barcodes.length > 0 || i.barcode).length,
            },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
