import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, TextArea } from "@/components/ui/input";
import { SupplierEditForm } from "@/components/accounting-edit-form";
import { DetailsCard } from "@/components/details-card";
import { DeleteSupplierButton } from "../../delete-buttons";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate, formatPaymentMethod, money } from "@/lib/format";

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.suppliersData);
  const accountId = session.user.accountId;
  const { id } = await params;

  const [supplier, purchases, purchaseAgg] = await Promise.all([
    prisma.supplier.findFirst({
      where: { id, accountId, isDeleted: false },
    }),
    prisma.purchaseInvoice.findMany({
      where: { accountId, supplierId: id, isDeleted: false },
      orderBy: { invoiceDate: "desc" },
      take: 100,
    }),
    prisma.purchaseInvoice.aggregate({
      where: { accountId, supplierId: id, isDeleted: false },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
  ]);

  if (!supplier) notFound();

  const purchaseTotal = Number(purchaseAgg._sum.totalAmount ?? 0);
  const purchaseCount = purchaseAgg._count._all;

  return (
    <div>
      <PageHeader
        title={supplier.name}
        description={[supplier.code, supplier.phone, supplier.contactPerson]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/app/accounting?tab=suppliers">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            {purchaseCount === 0 ? <DeleteSupplierButton id={supplier.id} /> : null}
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Purchases", value: purchaseCount },
          { label: "Purchase total", value: money(purchaseTotal) },
          { label: "Status", value: supplier.isActive ? "Active" : "Inactive" },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <DetailsCard
          title="Supplier details"
          editTitle="Edit supplier"
          editDescription={`Code ${supplier.code}`}
          fields={[
            { label: "Supplier name", value: supplier.name, wide: true },
            { label: "Contact person", value: supplier.contactPerson },
            { label: "Phone", value: supplier.phone },
            { label: "Code", value: supplier.code },
            { label: "Active", value: supplier.isActive ? "Yes" : "No" },
            { label: "Address", value: supplier.address, wide: true },
            { label: "Notes", value: supplier.notes, wide: true },
          ]}
        >
          <SupplierEditForm className="space-y-3">
            <input type="hidden" name="id" value={supplier.id} />
            <div>
              <Label htmlFor="name">Supplier Name</Label>
              <Input id="name" name="name" required defaultValue={supplier.name} />
            </div>
            <div>
              <Label htmlFor="contactPerson">Contact Person Name</Label>
              <Input
                id="contactPerson"
                name="contactPerson"
                defaultValue={supplier.contactPerson ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" name="phone" defaultValue={supplier.phone ?? ""} />
            </div>
            <div>
              <Label htmlFor="address">Address</Label>
              <TextArea id="address" name="address" rows={2} defaultValue={supplier.address ?? ""} />
            </div>
            <div>
              <Label htmlFor="notes">Notes</Label>
              <TextArea id="notes" name="notes" rows={2} defaultValue={supplier.notes ?? ""} />
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input type="checkbox" name="isActive" defaultChecked={supplier.isActive} />
              Active
            </label>
          </SupplierEditForm>
        </DetailsCard>

        <section className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
          <h3 className="mb-4 font-[family-name:var(--font-display)] text-lg">Purchases</h3>
          <DataTable
            columns={["Invoice", "Date", "Payment", "Total", "Status"]}
            empty={purchases.length === 0}
          >
            {purchases.map((p) => (
              <Tr key={p.id} href={`/app/accounting/purchases/${p.id}`}>
                <Td className="font-mono text-xs">{p.invoiceNumber}</Td>
                <Td>{formatDate(p.invoiceDate)}</Td>
                <Td>{formatPaymentMethod(p.paymentMethod)}</Td>
                <Td>{money(p.totalAmount)}</Td>
                <Td>{p.status}</Td>
              </Tr>
            ))}
          </DataTable>
        </section>
      </div>
    </div>
  );
}
