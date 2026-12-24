import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { CategoryCombobox } from "@/components/category-combobox";
import { FormDialog } from "@/components/form-dialog";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { createService } from "@/app/actions/catalog";
import { prisma } from "@/lib/prisma";
import { canAccess, requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { getServiceCategoryNames } from "@/lib/service-categories";
import { money } from "@/lib/format";
import { Prisma } from "@prisma/client";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; active?: string; category?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.servicesData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const activeFilter = sp.active ?? "all";
  const categoryFilter = (sp.category ?? "all").trim() || "all";

  const where: Prisma.ServiceWhereInput = { accountId, isDeleted: false };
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

  const [services, categoryNames, activeCount, inactiveCount] = await Promise.all([
    prisma.service.findMany({
      where,
      orderBy: { name: "asc" },
      include: { category: { select: { name: true } } },
    }),
    getServiceCategoryNames(accountId),
    prisma.service.count({ where: { accountId, isDeleted: false, isActive: true } }),
    prisma.service.count({ where: { accountId, isDeleted: false, isActive: false } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Services"
        description="Billable services such as personal training and classes."
        actions={
          <>
            <Link href="/app/services/reports">
              <Button variant="secondary" icon={<IconReport />}>Reports</Button>
            </Link>
            {canAccess(session, PERMISSIONS.addService) ? (
              <NewServiceDialog categoryNames={categoryNames} />
            ) : null}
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
          { label: "Active", value: activeCount },
          { label: "Inactive", value: inactiveCount },
          { label: "Listed", value: services.length },
        ]}
      />

      <div className="mb-6 min-w-0">
        <DataTable
          columns={["Description", "Category", "Cost", "Sale", "Active"]}
          empty={services.length === 0}
        >
          {services.map((svc) => (
            <Tr key={svc.id} href={`/app/services/${svc.id}`}>
              <Td className="font-medium">{svc.name}</Td>
              <Td>{svc.category?.name ?? "—"}</Td>
              <Td>{money(svc.costPrice)}</Td>
              <Td>{money(svc.salePrice)}</Td>
              <Td>{svc.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>
      </div>
    </div>
  );
}

function NewServiceDialog({ categoryNames }: { categoryNames: string[] }) {
  return (
    <FormDialog
      title="New service"
      triggerLabel="+ New service"
      action={createService}
      submitLabel="Save service"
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
          <Label htmlFor="costPrice">Cost</Label>
          <Input id="costPrice" name="costPrice" type="number" step="0.01" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="salePrice">Sale price</Label>
          <Input id="salePrice" name="salePrice" type="number" step="0.01" defaultValue={0} />
        </div>
      </div>
    </FormDialog>
  );
}
