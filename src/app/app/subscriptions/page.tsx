import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { CategoryCombobox } from "@/components/category-combobox";
import { FormDialog } from "@/components/form-dialog";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { createSubscription } from "@/app/actions/catalog";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getSubscriptionCategoryNames } from "@/lib/subscription-categories";
import { money } from "@/lib/format";
import { Prisma } from "@prisma/client";

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; active?: string; category?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.subscriptionsData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const activeFilter = sp.active ?? "all";
  const categoryFilter = (sp.category ?? "all").trim() || "all";

  const where: Prisma.SubscriptionWhereInput = { accountId, isDeleted: false };
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { code: { contains: query, mode: "insensitive" } },
      { description: { contains: query, mode: "insensitive" } },
      { category: { name: { contains: query, mode: "insensitive" } } },
    ];
  }
  if (activeFilter === "yes") where.isActive = true;
  if (activeFilter === "no") where.isActive = false;
  if (categoryFilter !== "all") {
    where.category = { name: { equals: categoryFilter, mode: "insensitive" } };
  }

  const [plans, categoryNames, activeCount, inactiveCount] = await Promise.all([
    prisma.subscription.findMany({
      where,
      orderBy: { name: "asc" },
      include: { category: { select: { name: true } } },
    }),
    getSubscriptionCategoryNames(accountId),
    prisma.subscription.count({ where: { accountId, isDeleted: false, isActive: true } }),
    prisma.subscription.count({ where: { accountId, isDeleted: false, isActive: false } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        description="Membership plans sold on subscription receipts."
        actions={
          <>
            <Link href="/app/subscriptions/reports">
              <Button variant="secondary" icon={<IconReport />}>Reports</Button>
            </Link>
            <NewPlanDialog categoryNames={categoryNames} />
          </>
        }
      />

      <form className="mb-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input name="q" defaultValue={query} placeholder="Search description…" />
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
          { label: "Active plans", value: activeCount },
          { label: "Inactive", value: inactiveCount },
          { label: "Listed", value: plans.length },
        ]}
      />

      <div className="mb-6 min-w-0">
        <DataTable
          columns={["Description", "Category", "Duration", "Unit", "Sale", "Active"]}
          empty={plans.length === 0}
        >
          {plans.map((plan) => (
            <Tr key={plan.id} href={`/app/subscriptions/${plan.id}`}>
              <Td className="font-medium">{plan.name}</Td>
              <Td>{plan.category?.name ?? "—"}</Td>
              <Td>{plan.durationDays}</Td>
              <Td>{plan.durationUnit}</Td>
              <Td>{money(plan.salePrice)}</Td>
              <Td>{plan.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>
      </div>
    </div>
  );
}

function NewPlanDialog({ categoryNames }: { categoryNames: string[] }) {
  return (
    <FormDialog
      title="New subscription plan"
      triggerLabel="+ New plan"
      action={createSubscription}
      submitLabel="Save plan"
    >
      <div>
        <Label htmlFor="name">Description</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="category">Category</Label>
        <CategoryCombobox categories={categoryNames} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="durationDays">Duration</Label>
          <Input id="durationDays" name="durationDays" type="number" defaultValue={30} />
        </div>
        <div>
          <Label htmlFor="durationUnit">Unit</Label>
          <Select id="durationUnit" name="durationUnit" defaultValue="DAY">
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
        <Input id="salePrice" name="salePrice" type="number" step="0.01" defaultValue={0} />
      </div>
    </FormDialog>
  );
}
