import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { CategoryCombobox } from "@/components/category-combobox";
import { FormDialog } from "@/components/form-dialog";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { createItem } from "@/app/actions/catalog";
import { prisma } from "@/lib/prisma";
import { canAccess, requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getItemCategoryNames } from "@/lib/item-categories";
import { EXCLUDE_PAYOFF_RECEIPTS } from "@/lib/sales-receipts";
import { money } from "@/lib/format";
import { Prisma } from "@prisma/client";

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; active?: string; category?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.itemsData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const activeFilter = sp.active ?? "all";
  const categoryFilter = (sp.category ?? "all").trim() || "all";

  const where: Prisma.ItemWhereInput = { accountId, isDeleted: false };
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { sku: { contains: query, mode: "insensitive" } },
      { barcode: { contains: query, mode: "insensitive" } },
      { barcodes: { some: { barcode: { contains: query, mode: "insensitive" } } } },
      { category: { name: { contains: query, mode: "insensitive" } } },
    ];
  }
  if (activeFilter === "yes") where.isActive = true;
  if (activeFilter === "no") where.isActive = false;
  if (categoryFilter !== "all") {
    where.category = { name: { equals: categoryFilter, mode: "insensitive" } };
  }

  const [items, categoryNames, activeCount, inactiveCount] = await Promise.all([
    prisma.item.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        category: { select: { name: true } },
        barcodes: { where: { isDeleted: false } },
      },
    }),
    getItemCategoryNames(accountId),
    prisma.item.count({ where: { accountId, isDeleted: false, isActive: true } }),
    prisma.item.count({ where: { accountId, isDeleted: false, isActive: false } }),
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

  return (
    <div>
      <PageHeader
        title="Items"
        description="Retail catalog with barcodes and pricing."
        actions={
          <>
            <Link href="/app/items/reports">
              <Button variant="secondary" icon={<IconReport />}>Reports</Button>
            </Link>
            {canAccess(session, PERMISSIONS.addItem) ? (
              <NewItemDialog categoryNames={categoryNames} />
            ) : null}
          </>
        }
      />

      <form className="mb-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input name="q" defaultValue={query} placeholder="Search description or barcode…" />
        <Select name="category" defaultValue={categoryFilter}>
          <option value="all">All categories</option>
          {categoryNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <Select name="active" defaultValue={activeFilter}>
          <option value="all">All statuses</option>
          <option value="yes">Active</option>
          <option value="no">Inactive</option>
        </Select>
        <Button type="submit" variant="secondary">
          Apply filters
        </Button>
      </form>

      <SummaryStrip
        items={[
          { label: "Active", value: activeCount },
          { label: "Inactive", value: inactiveCount },
          { label: "Listed", value: items.length },
        ]}
      />

      <div className="mb-6 min-w-0">
        <DataTable
          columns={["Description", "Category", "Barcodes", "Stock", "Sale", "Active"]}
          empty={items.length === 0}
        >
          {items.map((item) => {
            const stock = Number((stockByItem.get(item.id) ?? 0).toFixed(4));
            return (
              <Tr key={item.id} href={`/app/items/${item.id}`}>
                <Td className="font-medium">{item.name}</Td>
                <Td>{item.category?.name ?? "—"}</Td>
                <Td className="max-w-[180px] truncate text-xs">
                  {item.barcodes.length
                    ? item.barcodes.map((b) => b.barcode).join(", ")
                    : item.barcode ?? "—"}
                </Td>
                <Td>{stock}</Td>
                <Td>{money(item.salePrice)}</Td>
                <Td>{item.isActive ? "Yes" : "No"}</Td>
              </Tr>
            );
          })}
        </DataTable>
      </div>
    </div>
  );
}

function NewItemDialog({ categoryNames }: { categoryNames: string[] }) {
  return (
    <FormDialog
      title="New item"
      triggerLabel="+ New item"
      action={createItem}
      submitLabel="Save item"
    >
      <div>
        <Label htmlFor="name">Description</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="category">Category</Label>
        <CategoryCombobox categories={categoryNames} />
      </div>
      <div>
        <Label htmlFor="barcodes">Barcodes (one per line)</Label>
        <TextArea id="barcodes" name="barcodes" rows={3} />
      </div>
      <div>
        <Label htmlFor="salePrice">Sale price</Label>
        <Input id="salePrice" name="salePrice" type="number" step="0.01" defaultValue={0} />
      </div>
    </FormDialog>
  );
}
