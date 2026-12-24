import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft, IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { CategoryCombobox } from "@/components/category-combobox";
import { DetailsCard } from "@/components/details-card";
import { ServiceEditForm } from "@/components/service-edit-form";
import { SelectableSalesReceipts } from "@/components/selectable-sales-receipts";
import { DeleteServiceButton } from "../delete-service-button";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getServiceCategoryNames } from "@/lib/service-categories";
import { money } from "@/lib/format";

export default async function ServiceDetailPage({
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

  const [service, salesReceipts, salesAgg, categoryNames] = await Promise.all([
    prisma.service.findFirst({
      where: { id, accountId, isDeleted: false },
      include: { category: { select: { name: true } } },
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
      _sum: { lineTotal: true },
      _count: { _all: true },
    }),
    getServiceCategoryNames(accountId),
  ]);

  if (!service) notFound();

  const salesTotal = Number(salesAgg._sum.lineTotal ?? 0);
  const salesCount = salesAgg._count._all;
  const hasRelatedReceipts = salesCount > 0 || salesReceipts.length > 0 || salesTotal > 0;

  const detailParts = [
    service.category?.name ? `Category: ${service.category.name}` : null,
    `Cost: ${money(service.costPrice)}`,
    `Sale Price: ${money(service.salePrice)}`,
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        title={service.name}
        description={detailParts.join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/services/${service.id}/report`}>
              <Button variant="secondary" icon={<IconReport />}>Report</Button>
            </Link>
            <Link href="/app/services">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            {!hasRelatedReceipts ? <DeleteServiceButton id={service.id} /> : null}
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Sales", value: money(salesTotal) },
          { label: "Cost", value: money(service.costPrice) },
          { label: "Sale price", value: money(service.salePrice) },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <DetailsCard
          title="Service details"
          editTitle="Edit service"
          editDescription={`Code ${service.code}`}
          fields={[
            { label: "Description", value: service.name, wide: true },
            { label: "Category", value: service.category?.name },
            { label: "Code", value: service.code },
            { label: "Cost", value: money(service.costPrice) },
            { label: "Sale price", value: money(service.salePrice) },
            { label: "Active", value: service.isActive ? "Yes" : "No" },
          ]}
        >
          <ServiceEditForm className="space-y-3">
            <input type="hidden" name="id" value={service.id} />
            <div>
              <Label htmlFor="name">Description</Label>
              <Input id="name" name="name" required defaultValue={service.name} />
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              <CategoryCombobox
                categories={categoryNames}
                defaultValue={service.category?.name ?? ""}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="costPrice">Cost</Label>
                <Input
                  id="costPrice"
                  name="costPrice"
                  type="number"
                  step="0.01"
                  defaultValue={Number(service.costPrice)}
                />
              </div>
              <div>
                <Label htmlFor="salePrice">Sale price</Label>
                <Input
                  id="salePrice"
                  name="salePrice"
                  type="number"
                  step="0.01"
                  defaultValue={Number(service.salePrice)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input type="checkbox" name="isActive" defaultChecked={service.isActive} />
              Active
            </label>
          </ServiceEditForm>
        </DetailsCard>

        <div className="min-w-0">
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
        </div>
      </div>
    </div>
  );
}
