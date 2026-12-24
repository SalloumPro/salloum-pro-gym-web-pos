import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft, IconBuilding } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DeletePurchaseButton } from "../../delete-buttons";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDateTime,
  formatPaymentMethod,
  money,
} from "@/lib/format";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.addPurchases);
  const accountId = session.user.accountId;
  const { id } = await params;

  const purchase = await prisma.purchaseInvoice.findFirst({
    where: { id, accountId, isDeleted: false },
    include: {
      supplier: { select: { id: true, name: true, code: true } },
      details: {
        where: { isDeleted: false },
        orderBy: { lineNumber: "asc" },
      },
    },
  });

  if (!purchase) notFound();

  return (
    <div>
      <PageHeader
        title={purchase.invoiceNumber}
        description={[
          formatDateTime(purchase.invoiceDate),
          purchase.supplier?.name ?? "No supplier",
          formatPaymentMethod(purchase.paymentMethod),
          purchase.status,
        ].join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            {purchase.supplier ? (
              <Link href={`/app/accounting/suppliers/${purchase.supplier.id}`}>
                <Button variant="secondary" icon={<IconBuilding />}>Supplier</Button>
              </Link>
            ) : null}
            <Link href="/app/accounting/purchases">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            <DeletePurchaseButton id={purchase.id} />
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Subtotal", value: money(purchase.subTotal) },
          { label: "Total", value: money(purchase.totalAmount) },
          { label: "Paid", value: money(purchase.paidAmount) },
          { label: "Lines", value: purchase.details.length },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <aside className="h-fit rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
          <h3 className="font-[family-name:var(--font-display)] text-lg">Purchase details</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Supplier</dt>
              <dd className="mt-0.5 font-medium">{purchase.supplier?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Payment</dt>
              <dd className="mt-0.5">{formatPaymentMethod(purchase.paymentMethod)}</dd>
            </div>
            {purchase.supplierInvoiceRef ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">
                  Supplier ref
                </dt>
                <dd className="mt-0.5">{purchase.supplierInvoiceRef}</dd>
              </div>
            ) : null}
            {purchase.notes ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap">{purchase.notes}</dd>
              </div>
            ) : null}
          </dl>
        </aside>

        <section className="min-w-0">
          <DataTable
            columns={["#", "Item", "SKU", "Qty", "Cost", "Total"]}
            empty={purchase.details.length === 0}
          >
            {purchase.details.map((d) => (
              <Tr
                key={d.id}
                href={d.itemId ? `/app/items/${d.itemId}` : undefined}
              >
                <Td>{d.lineNumber}</Td>
                <Td wrap className="font-medium">
                  {d.itemName}
                </Td>
                <Td className="font-mono text-xs">{d.itemSku}</Td>
                <Td>{Number(d.quantity)}</Td>
                <Td>{money(d.unitCost)}</Td>
                <Td>{money(d.lineTotal)}</Td>
              </Tr>
            ))}
          </DataTable>
        </section>
      </div>
    </div>
  );
}
