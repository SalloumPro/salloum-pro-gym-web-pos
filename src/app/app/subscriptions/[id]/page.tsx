import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft, IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { CategoryCombobox } from "@/components/category-combobox";
import { DetailsCard } from "@/components/details-card";
import { SubscriptionEditForm } from "@/components/subscription-edit-form";
import { SelectableSalesReceipts } from "@/components/selectable-sales-receipts";
import { DeleteSubscriptionButton } from "../delete-subscription-button";
import { getAccountFeatures } from "@/lib/account-features";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getSubscriptionCategoryNames } from "@/lib/subscription-categories";
import {
  formatDate,
  money,
  subscriptionStatusRowClass,
} from "@/lib/format";

const NEAR_EXPIRY_DAYS = 7;

export default async function SubscriptionDetailPage({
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

  const [plan, receipts, salesAgg, categoryNames] = await Promise.all([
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
    getSubscriptionCategoryNames(accountId),
  ]);

  if (!plan) notFound();

  const features = await getAccountFeatures(accountId);
  const nearExpiryDays = features.nearExpiryDays;
  const now = new Date();
  const nearExpiryCutoff = new Date(
    now.getTime() + nearExpiryDays * 24 * 60 * 60 * 1000,
  );

  const customers = plan.customersCurrent;
  const subscribedCount = customers.filter(
    (c) =>
      !c.isUnsubscribed &&
      c.subscriptionExpiryDate != null &&
      c.subscriptionExpiryDate >= now,
  ).length;
  const nearExpiryCount = customers.filter(
    (c) =>
      !c.isUnsubscribed &&
      c.subscriptionExpiryDate != null &&
      c.subscriptionExpiryDate >= now &&
      c.subscriptionExpiryDate <= nearExpiryCutoff,
  ).length;
  const unsubscribedCount = customers.length - subscribedCount;

  const salesTotal = Number(salesAgg._sum.lineTotal ?? 0);
  const salesCount = salesAgg._count._all;

  const durationLabel = (() => {
    const unit = plan.durationUnit.toLowerCase();
    const plural = plan.durationDays === 1 ? unit : `${unit}s`;
    return `${plan.durationDays} ${plural.charAt(0).toUpperCase()}${plural.slice(1)}`;
  })();

  const detailParts = [
    plan.category?.name ? `Category: ${plan.category.name}` : null,
    `Duration: ${durationLabel}`,
    `Sale Price: ${money(plan.salePrice)}`,
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        title={plan.name}
        description={detailParts.join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/subscriptions/${plan.id}/report`}>
              <Button variant="secondary" icon={<IconReport />}>Report</Button>
            </Link>
            <Link href="/app/subscriptions">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            <DeleteSubscriptionButton id={plan.id} hasReceipts={salesCount > 0} />
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Customers", value: customers.length },
          { label: "Subscribed", value: subscribedCount },
          { label: "Near expiry", value: nearExpiryCount },
          { label: "Unsubscribed", value: unsubscribedCount },
          { label: "Sales", value: money(salesTotal) },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <DetailsCard
          title="Plan details"
          editTitle="Edit subscription"
          fields={[
            { label: "Description", value: plan.name, wide: true },
            { label: "Category", value: plan.category?.name },
            { label: "Duration", value: durationLabel },
            { label: "Sale price", value: money(plan.salePrice) },
            { label: "Active", value: plan.isActive ? "Yes" : "No" },
          ]}
        >
          <SubscriptionEditForm className="space-y-3">
            <input type="hidden" name="id" value={plan.id} />
            <div>
              <Label htmlFor="name">Description</Label>
              <Input id="name" name="name" required defaultValue={plan.name} />
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              <CategoryCombobox
                categories={categoryNames}
                defaultValue={plan.category?.name ?? ""}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="durationDays">Duration</Label>
                <Input
                  id="durationDays"
                  name="durationDays"
                  type="number"
                  defaultValue={plan.durationDays}
                />
              </div>
              <div>
                <Label htmlFor="durationUnit">Unit</Label>
                <Select
                  id="durationUnit"
                  name="durationUnit"
                  defaultValue={plan.durationUnit}
                >
                  <option value="HOUR">Hour</option>
                  <option value="DAY">Day</option>
                  <option value="WEEK">Week</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="salePrice">Sale price</Label>
              <Input
                id="salePrice"
                name="salePrice"
                type="number"
                step="0.01"
                defaultValue={Number(plan.salePrice)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input type="checkbox" name="isActive" defaultChecked={plan.isActive} />
              Active
            </label>
          </SubscriptionEditForm>
        </DetailsCard>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="space-y-3">
            <h3 className="font-[family-name:var(--font-display)] text-lg">
              Customers on this plan
            </h3>
            <DataTable
              columns={["Fullname", "Phone", "Expiry", "Active"]}
              empty={customers.length === 0}
            >
              {customers.map((c) => (
                <Tr
                  key={c.id}
                  href={`/app/customers/${c.id}`}
                  className={subscriptionStatusRowClass({
                    expiryDate: c.subscriptionExpiryDate,
                    isUnsubscribed: c.isUnsubscribed,
                    subscriptionName: c.subscriptionName,
                    currentSubscriptionId: c.currentSubscriptionId,
                    nearExpiryDays,
                  })}
                >
                  <Td className="font-medium">{c.name}</Td>
                  <Td>{c.phone ?? "—"}</Td>
                  <Td>{formatDate(c.subscriptionExpiryDate)}</Td>
                  <Td>{c.isActive ? "Yes" : "No"}</Td>
                </Tr>
              ))}
            </DataTable>
          </section>

          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
            <h3 className="mb-4 font-[family-name:var(--font-display)] text-lg">
              Receipts
            </h3>
            <SelectableSalesReceipts
              receipts={receipts.map((d) => ({
                id: d.salesInvoice.id,
                invoiceNumber: d.salesInvoice.invoiceNumber,
                invoiceDate: d.salesInvoice.invoiceDate.toISOString(),
                paymentMethod: d.salesInvoice.paymentMethod,
                notes: d.salesInvoice.notes,
                totalAmount: Number(d.lineTotal),
                customerName: d.salesInvoice.customer?.name ?? null,
              }))}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
