import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { PrintButton } from "@/components/print-button";
import { ReportPrintShell } from "@/components/report-print-chrome";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requirePermission, requireSession } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate, formatDateTime, formatPaymentMethod, money } from "@/lib/format";
import {
  getStoreReportBranding,
  compactReportFilters,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import {
  BREAKDOWN_COLUMNS,
  BREAKDOWN_ROWS,
  loadAccountingReceipts,
  normalizeReceiptsFilter,
  type BreakdownColumn,
  type BreakdownRow,
} from "@/lib/accounting-receipts";
import { Prisma } from "@prisma/client";

function toneOf(value: number): "positive" | "negative" | undefined {
  return value > 0 ? "positive" : value < 0 ? "negative" : undefined;
}

const REPORT_TYPES = [
  { id: "receipts", label: "Receipts", permission: PERMISSIONS.receiptsData },
  { id: "purchases", label: "Purchases", permission: PERMISSIONS.addPurchases },
  { id: "suppliers", label: "Suppliers", permission: PERMISSIONS.suppliersData },
] as const;

type ReportType = (typeof REPORT_TYPES)[number]["id"];

function isReportType(value: string | undefined): value is ReportType {
  return REPORT_TYPES.some((t) => t.id === value);
}

export default async function AccountingReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    q?: string;
    kind?: string;
    from?: string;
    to?: string;
    payment?: string;
    active?: string;
  }>;
}) {
  const session = await requireSession();
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const type: ReportType = isReportType(sp.type) ? sp.type : "receipts";
  await requirePermission(REPORT_TYPES.find((t) => t.id === type)!.permission);
  const payment = sp.payment ?? "all";
  const active = sp.active ?? "all";
  const receiptFilter = normalizeReceiptsFilter(sp);

  const dateFilter = (field: "invoiceDate" | "expenseDate" | "createdAt") => {
    if (!sp.from && !sp.to) return {};
    const range: { gte?: Date; lte?: Date } = {};
    if (sp.from) range.gte = new Date(sp.from);
    if (sp.to) {
      const end = new Date(sp.to);
      end.setHours(23, 59, 59, 999);
      range.lte = end;
    }
    return { [field]: range };
  };

  const branding = await getStoreReportBranding(accountId);

  const filters = compactReportFilters(
    REPORT_TYPES.find((t) => t.id === type)?.label,
    type === "receipts" && receiptFilter.query ? `Search: ${receiptFilter.query}` : null,
    type === "receipts" && receiptFilter.kind !== "all"
      ? `Type: ${receiptFilter.kind === "sales" ? "Sales" : "Purchases"}`
      : null,
    ...reportDateRangeFilters(sp.from, sp.to),
    payment !== "all" ? `Payment: ${formatPaymentMethod(payment)}` : null,
    active === "yes" ? "Status: Active" : active === "no" ? "Status: Inactive" : null,
  );

  const title =
    type === "receipts"
      ? "Receipts report"
      : type === "purchases"
        ? "Purchases report"
        : "Suppliers report";

  let receiptsData: Awaited<ReturnType<typeof loadAccountingReceipts>> | null = null;
  let purchases: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: Date;
    paymentMethod: string;
    totalAmount: Prisma.Decimal;
    status: string;
    supplier: { name: string } | null;
  }> = [];
  let suppliers: Array<{
    id: string;
    code: string;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    isActive: boolean;
  }> = [];

  if (type === "receipts") {
    receiptsData = await loadAccountingReceipts(accountId, {
      q: receiptFilter.query,
      kind: receiptFilter.kind,
      payment,
      from: sp.from,
      to: sp.to,
    });
  } else if (type === "purchases") {
    const where: Prisma.PurchaseInvoiceWhereInput = {
      accountId,
      isDeleted: false,
      ...dateFilter("invoiceDate"),
    };
    if (payment !== "all") {
      where.paymentMethod = payment as Prisma.EnumPaymentMethodFilter["equals"];
    }
    purchases = await prisma.purchaseInvoice.findMany({
      where,
      orderBy: { invoiceDate: "desc" },
      include: { supplier: { select: { name: true } } },
    });
  } else {
    const where: Prisma.SupplierWhereInput = { accountId, isDeleted: false };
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
    suppliers = await prisma.supplier.findMany({
      where,
      orderBy: { name: "asc" },
    });
  }

  const purchaseTotal = purchases.reduce((sum, p) => sum + Number(p.totalAmount), 0);
  const breakdown = receiptsData?.breakdown;
  const columnTotal = (rowIds: BreakdownRow[], col: BreakdownColumn) =>
    breakdown ? rowIds.reduce((sum, id) => sum + breakdown[id][col], 0) : 0;
  const rowTotal = (id: BreakdownRow) =>
    breakdown ? BREAKDOWN_COLUMNS.reduce((sum, c) => sum + breakdown[id][c.id], 0) : 0;
  const incomeRows: BreakdownRow[] = ["sales", "subscriptions", "services"];
  const backParams = new URLSearchParams();
  if (type === "suppliers") {
    backParams.set("tab", "suppliers");
    if (active !== "all") backParams.set("active", active);
  } else {
    backParams.set("tab", "receipts");
    if (receiptFilter.query) backParams.set("q", receiptFilter.query);
    if (receiptFilter.kind !== "all") backParams.set("kind", receiptFilter.kind);
    if (payment !== "all") backParams.set("payment", payment);
    if (sp.from) backParams.set("from", sp.from);
    if (sp.to) backParams.set("to", sp.to);
  }
  const backHref =
    type === "purchases" ? "/app/accounting/purchases" : `/app/accounting?${backParams.toString()}`;

  return (
    <div>
      <PageHeader
        title="Accounting reports"
        description="Printable receipts, purchases, and suppliers."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href={backHref}>
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
          </div>
        }
      />

      <ReportPrintShell title={title} filters={filters} branding={branding}>
        {type === "receipts" && receiptsData && breakdown && (
          <>
            <DataTable
              columns={["Invoice", "Date", "Customer / Supplier", "Type", "Payment", "Total"]}
              empty={receiptsData.rows.length === 0}
            >
              {receiptsData.rows.map((r) => (
                <Tr key={r.key}>
                  <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                  <Td>{formatDateTime(r.date)}</Td>
                  <Td wrap>{r.party}</Td>
                  <Td>{r.type}</Td>
                  <Td>{r.payment}</Td>
                  <Td>{money(r.total)}</Td>
                </Tr>
              ))}
            </DataTable>

            <SummaryStrip
              variant="table"
              items={[
                { label: "Receipts count", value: receiptsData.analysis.count },
                { label: "Total sales", value: money(receiptsData.analysis.salesTotal) },
                {
                  label: "Sales profit",
                  value: money(receiptsData.analysis.salesProfit),
                  tone: toneOf(receiptsData.analysis.salesProfit),
                },
                { label: "Total purchases", value: money(receiptsData.analysis.purchasesTotal) },
                {
                  label: "Gross profit",
                  value: money(receiptsData.analysis.grossProfit),
                  tone: toneOf(receiptsData.analysis.grossProfit),
                },
              ]}
            />

            <div className="report-analysis-wrap mt-4 overflow-x-auto border border-[var(--line)] bg-[var(--surface)]">
              <table className="report-analysis-table w-full min-w-[560px] text-sm">
                <thead className="bg-[var(--surface-2)] text-xs uppercase tracking-wide text-[var(--ink-muted)]">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-semibold sm:px-4">By payment</th>
                    {BREAKDOWN_COLUMNS.map((c) => (
                      <th key={c.id} className="px-3 py-2.5 text-right font-semibold sm:px-4">
                        {c.label}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right font-semibold sm:px-4">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {BREAKDOWN_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-normal break-words px-3 py-2.5 font-medium sm:px-4">{row.label}</td>
                      {BREAKDOWN_COLUMNS.map((c) => (
                        <td key={c.id} className="whitespace-normal break-words px-3 py-2.5 text-right sm:px-4">
                          {money(breakdown[row.id][c.id])}
                        </td>
                      ))}
                      <td className="whitespace-normal break-words px-3 py-2.5 text-right font-semibold sm:px-4">
                        {money(rowTotal(row.id))}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[var(--surface-2)] font-semibold">
                    <td className="whitespace-normal break-words px-3 py-2.5 sm:px-4">Total</td>
                    {BREAKDOWN_COLUMNS.map((c) => (
                      <td key={c.id} className="whitespace-normal break-words px-3 py-2.5 text-right sm:px-4">
                        {money(columnTotal(incomeRows, c.id))}
                      </td>
                    ))}
                    <td className="whitespace-normal break-words px-3 py-2.5 text-right sm:px-4">
                      {money(incomeRows.reduce((sum, id) => sum + rowTotal(id), 0))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}

        {type === "purchases" && (
          <>
            <DataTable
              columns={["Invoice", "Date", "Supplier", "Payment", "Total", "Status"]}
              empty={purchases.length === 0}
            >
              {purchases.map((p) => (
                <Tr key={p.id}>
                  <Td className="font-mono text-xs">{p.invoiceNumber}</Td>
                  <Td>{formatDate(p.invoiceDate)}</Td>
                  <Td wrap>{p.supplier?.name ?? "—"}</Td>
                  <Td>{formatPaymentMethod(p.paymentMethod)}</Td>
                  <Td>{money(p.totalAmount)}</Td>
                  <Td>{p.status}</Td>
                </Tr>
              ))}
            </DataTable>
            <SummaryStrip
              variant="table"
              items={[
                { label: "Purchases", value: purchases.length },
                { label: "Total", value: money(purchaseTotal) },
              ]}
            />
          </>
        )}

        {type === "suppliers" && (
          <>
            <DataTable
              columns={["Code", "Name", "Contact", "Phone", "Active"]}
              empty={suppliers.length === 0}
            >
              {suppliers.map((s) => (
                <Tr key={s.id}>
                  <Td className="font-mono text-xs">{s.code}</Td>
                  <Td wrap className="font-medium">
                    {s.name}
                  </Td>
                  <Td wrap>{s.contactPerson ?? "—"}</Td>
                  <Td>{s.phone ?? "—"}</Td>
                  <Td>{s.isActive ? "Yes" : "No"}</Td>
                </Tr>
              ))}
            </DataTable>
            <SummaryStrip
              variant="table"
              items={[
                { label: "Suppliers", value: suppliers.length },
                {
                  label: "Active",
                  value: suppliers.filter((s) => s.isActive).length,
                },
              ]}
            />
          </>
        )}
      </ReportPrintShell>
    </div>
  );
}
