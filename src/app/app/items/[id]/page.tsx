import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft, IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, TextArea } from "@/components/ui/input";
import { CategoryCombobox } from "@/components/category-combobox";
import { DetailsCard } from "@/components/details-card";
import { ItemEditForm } from "@/components/item-edit-form";
import { SelectableSalesReceipts } from "@/components/selectable-sales-receipts";
import { DeleteItemButton } from "../delete-item-button";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getItemCategoryNames } from "@/lib/item-categories";
import { formatDate, money } from "@/lib/format";

export default async function ItemDetailPage({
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

  const [item, salesReceipts, salesAgg, purchaseDetails, purchaseAgg, categoryNames] =
    await Promise.all([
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
        take: 100,
        include: {
          salesInvoice: {
            include: {
              customer: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.salesDetail.aggregate({
        where: salesWhere,
        _sum: { lineTotal: true, quantity: true },
        _count: { _all: true },
      }),
      prisma.purchaseDetail.findMany({
        where: purchaseWhere,
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { purchaseInvoice: true },
      }),
      prisma.purchaseDetail.aggregate({
        where: purchaseWhere,
        _sum: { lineTotal: true },
      }),
      getItemCategoryNames(accountId),
    ]);

  if (!item) notFound();

  const salesTotal = Number(salesAgg._sum.lineTotal ?? 0);
  const salesCount = salesAgg._count._all;
  const purchaseTotal = Number(purchaseAgg._sum.lineTotal ?? 0);
  const hasRelatedReceipts =
    salesCount > 0 ||
    salesReceipts.length > 0 ||
    purchaseDetails.length > 0 ||
    purchaseTotal > 0;
  const barcodeDefault =
    item.barcodes.map((b) => b.barcode).join("\n") || item.barcode || "";
  const barcodeLabel = item.barcodes.length
    ? item.barcodes.map((b) => b.barcode).join(", ")
    : item.barcode ?? "—";

  const detailParts = [
    item.category?.name ? `Category: ${item.category.name}` : null,
    `Unit: ${item.unitName}`,
    `Sale Price: ${money(item.salePrice)}`,
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        title={item.name}
        description={detailParts.join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/items/${item.id}/report`}>
              <Button variant="secondary" icon={<IconReport />}>Report</Button>
            </Link>
            <Link href="/app/items">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            {!hasRelatedReceipts ? <DeleteItemButton id={item.id} /> : null}
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Sales", value: money(salesTotal) },
          { label: "Purchases", value: money(purchaseTotal) },
          {
            label: "Stock",
            value: item.trackStock ? String(Number(item.stockQuantity)) : "—",
          },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <DetailsCard
          title="Item details"
          editTitle="Edit item"
          editDescription={`SKU ${item.sku}`}
          fields={[
            { label: "Description", value: item.name, wide: true },
            { label: "Category", value: item.category?.name },
            { label: "Unit", value: item.unitName },
            { label: "Sale price", value: money(item.salePrice) },
            { label: "Active", value: item.isActive ? "Yes" : "No" },
            { label: "SKU", value: item.sku },
            { label: "Barcodes", value: barcodeLabel, wide: true },
          ]}
        >
          <ItemEditForm className="space-y-3">
            <input type="hidden" name="id" value={item.id} />
            <div>
              <Label htmlFor="name">Description</Label>
              <Input id="name" name="name" required defaultValue={item.name} />
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              <CategoryCombobox
                categories={categoryNames}
                defaultValue={item.category?.name ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="barcodes">Barcodes (one per line)</Label>
              <TextArea id="barcodes" name="barcodes" rows={3} defaultValue={barcodeDefault} />
            </div>
            <div>
              <Label htmlFor="unitName">Unit</Label>
              <Input id="unitName" name="unitName" defaultValue={item.unitName} />
            </div>
            <div>
              <Label htmlFor="salePrice">Sale price</Label>
              <Input
                id="salePrice"
                name="salePrice"
                type="number"
                step="0.01"
                defaultValue={Number(item.salePrice)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input type="checkbox" name="isActive" defaultChecked={item.isActive} />
              Active
            </label>
          </ItemEditForm>
        </DetailsCard>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
            <h3 className="mb-4 font-[family-name:var(--font-display)] text-lg">
              Sales receipts
            </h3>
            <SelectableSalesReceipts
              receipts={salesReceipts.map((d) => ({
                id: d.salesInvoice.id,
                invoiceNumber: d.salesInvoice.invoiceNumber,
                invoiceDate: d.salesInvoice.invoiceDate.toISOString(),
                paymentMethod: d.salesInvoice.paymentMethod,
                notes: d.salesInvoice.notes,
                totalAmount: Number(d.lineTotal),
                customerName: d.salesInvoice.customer?.name ?? null,
                quantity: Number(d.quantity),
              }))}
            />
          </section>

          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
            <h3 className="mb-4 font-[family-name:var(--font-display)] text-lg">
              Purchases
            </h3>
            {purchaseDetails.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No purchases yet.</p>
            ) : (
              <div className="space-y-2">
                {purchaseDetails.map((d) => (
                  <div
                    key={d.id}
                    className="flex justify-between gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {d.purchaseInvoice.invoiceNumber}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {formatDate(d.purchaseInvoice.invoiceDate)} · qty{" "}
                        {Number(d.quantity)}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold">{money(d.lineTotal)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
