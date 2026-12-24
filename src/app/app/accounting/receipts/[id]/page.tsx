import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconArrowLeft, IconReceipt, IconUser } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDateTime,
  formatPaymentMethod,
  money,
} from "@/lib/format";

export default async function ReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.receiptsData);
  const accountId = session.user.accountId;
  const { id } = await params;

  const receipt = await prisma.salesInvoice.findFirst({
    where: { id, accountId, isDeleted: false },
    include: {
      customer: { select: { id: true, name: true, code: true } },
      cashierUser: { select: { displayName: true, username: true } },
      details: {
        where: { isDeleted: false },
        orderBy: { lineNumber: "asc" },
      },
    },
  });

  if (!receipt) notFound();

  const linesTotal = receipt.details.reduce((sum, d) => sum + Number(d.lineTotal), 0);

  return (
    <div>
      <PageHeader
        title={receipt.invoiceNumber}
        description={[
          formatDateTime(receipt.invoiceDate),
          receipt.customer?.name ?? "—",
          formatPaymentMethod(receipt.paymentMethod, receipt.notes),
          receipt.status,
        ].join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            {receipt.customer ? (
              <Link href={`/app/customers/${receipt.customer.id}`}>
                <Button variant="secondary" icon={<IconUser />}>Customer</Button>
              </Link>
            ) : null}
            <Link href={`/app/home?receipt=${receipt.id}`}>
              <Button variant="secondary" icon={<IconReceipt />}>Open in POS</Button>
            </Link>
            <Link href="/app/accounting?tab=receipts">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
          </div>
        }
      />

      <SummaryStrip
        items={[
          { label: "Subtotal", value: money(receipt.subTotal) },
          { label: "Discount", value: money(receipt.discountAmount) },
          { label: "Total", value: money(receipt.totalAmount) },
          { label: "Paid", value: money(receipt.paidAmount) },
          { label: "Lines", value: receipt.details.length },
        ]}
      />

      <div className="mb-6 grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <aside className="h-fit rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
          <h3 className="font-[family-name:var(--font-display)] text-lg">Receipt details</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Customer</dt>
              <dd className="mt-0.5 font-medium">{receipt.customer?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Cashier</dt>
              <dd className="mt-0.5">
                {receipt.cashierUser.displayName || receipt.cashierUser.username}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Type</dt>
              <dd className="mt-0.5">{receipt.isSubscription ? "Subscription" : "Sale"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Payment</dt>
              <dd className="mt-0.5">
                {formatPaymentMethod(receipt.paymentMethod, receipt.notes)}
              </dd>
            </div>
            {receipt.notes ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap">{receipt.notes}</dd>
              </div>
            ) : null}
          </dl>
        </aside>

        <section className="min-w-0">
          <DataTable
            columns={["#", "Description", "Qty", "Price", "Discount", "Total"]}
            empty={receipt.details.length === 0}
          >
            {receipt.details.map((d) => (
              <Tr key={d.id}>
                <Td>{d.lineNumber}</Td>
                <Td wrap className="font-medium">
                  {d.itemName}
                </Td>
                <Td>{Number(d.quantity)}</Td>
                <Td>{money(d.unitPrice)}</Td>
                <Td>{money(d.discountAmount)}</Td>
                <Td>{money(d.lineTotal)}</Td>
              </Tr>
            ))}
          </DataTable>
          <p className="mt-3 text-right text-sm text-[var(--ink-muted)]">
            Lines total {money(linesTotal)}
          </p>
        </section>
      </div>
    </div>
  );
}
