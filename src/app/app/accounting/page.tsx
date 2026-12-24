import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import {
  createSupplier,
  setCashDrawerOpening,
  updateCashDrawerEntry,
} from "@/app/actions/accounting";
import { DeleteCashDrawerButton } from "./delete-buttons";
import { FormDialog } from "@/components/form-dialog";
import { ReceiptsFilterForm } from "@/components/receipts-filter-form";
import {
  AccountingReceiptsTable,
  type AccountingReceiptRow,
} from "@/components/accounting-receipts-table";
import { loadAccountingReceipts } from "@/lib/accounting-receipts";
import { prisma } from "@/lib/prisma";
import { canAccess, requireSession } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDate,
  isBalancePayOffReceipt,
  money,
} from "@/lib/format";
import { EXCLUDE_PAYOFF_RECEIPTS } from "@/lib/sales-receipts";
import { Prisma } from "@prisma/client";

const TABS = [
  { id: "receipts", label: "Receipts", permission: PERMISSIONS.receiptsData },
  { id: "suppliers", label: "Suppliers", permission: PERMISSIONS.suppliersData },
  { id: "cashdrawer", label: "Cash drawer", permission: PERMISSIONS.cashDrawer },
] as const;

type TabId = (typeof TABS)[number]["id"];


function isTab(value: string | undefined): value is TabId {
  return TABS.some((t) => t.id === value);
}

function dateRange(
  from?: string,
  to?: string,
): { gte?: Date; lte?: Date } | undefined {
  if (!from && !to) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (from) range.gte = new Date(from);
  if (to) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    range.lte = end;
  }
  return range;
}

type CashDrawerRow = {
  id: string;
  asOfDate: Date;
  openingAmount: Prisma.Decimal;
  notes: string | null;
  createdAt: Date;
};

/** Each opening covers sales/purchases from its date until the next opening (or now). */
async function buildCashDrawerTotals(accountId: string, rows: CashDrawerRow[]) {
  if (rows.length === 0) return [];

  const allEntries = await prisma.cashDrawerEntry.findMany({
    where: { accountId, isDeleted: false },
    orderBy: [{ asOfDate: "asc" }, { createdAt: "asc" }],
    select: { id: true, asOfDate: true },
  });

  const periodEnd = new Map<string, Date | null>();
  allEntries.forEach((entry, index) => {
    periodEnd.set(entry.id, allEntries[index + 1]?.asOfDate ?? null);
  });

  const earliest = rows.reduce(
    (min, r) => (r.asOfDate < min ? r.asOfDate : min),
    rows[0].asOfDate,
  );

  const [sales, purchases] = await Promise.all([
    prisma.salesInvoice.findMany({
      where: {
        accountId,
        isDeleted: false,
        invoiceDate: { gte: earliest },
        AND: [EXCLUDE_PAYOFF_RECEIPTS],
      },
      select: {
        invoiceDate: true,
        totalAmount: true,
        notes: true,
        details: { where: { isDeleted: false }, select: { itemSku: true } },
      },
    }),
    prisma.purchaseInvoice.findMany({
      where: { accountId, isDeleted: false, invoiceDate: { gte: earliest } },
      select: { invoiceDate: true, totalAmount: true },
    }),
  ]);

  const saleRows = sales.filter(
    (s) => !isBalancePayOffReceipt(s.notes) && !s.details.some((d) => d.itemSku === "PAYOFF"),
  );

  const inPeriod = (date: Date, start: Date, end: Date | null) =>
    date >= start && (end === null || date < end);

  return rows.map((row) => {
    const end = periodEnd.get(row.id) ?? null;
    const salesTotal = saleRows
      .filter((s) => inPeriod(s.invoiceDate, row.asOfDate, end))
      .reduce((sum, s) => sum + Number(s.totalAmount), 0);
    const purchaseTotal = purchases
      .filter((p) => inPeriod(p.invoiceDate, row.asOfDate, end))
      .reduce((sum, p) => sum + Number(p.totalAmount), 0);
    const opening = Number(row.openingAmount);
    return {
      ...row,
      totalWithSales: opening + salesTotal,
      grandTotal: opening + salesTotal - purchaseTotal,
    };
  });
}

export default async function AccountingPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    kind?: string;
    from?: string;
    to?: string;
    payment?: string;
    active?: string;
    haveBalance?: string;
    edit?: string;
  }>;
}) {
  const session = await requireSession();
  const accountId = session.user.accountId;
  const sp = await searchParams;
  if (sp.tab === "purchases") redirect("/app/accounting/purchases");
  const allowedTabs = TABS.filter((t) => canAccess(session, t.permission));
  if (allowedTabs.length === 0) {
    redirect(
      canAccess(session, PERMISSIONS.addPurchases)
        ? "/app/accounting/purchases"
        : "/app/home?error=forbidden",
    );
  }
  const active: TabId =
    isTab(sp.tab) && allowedTabs.some((t) => t.id === sp.tab) ? sp.tab : allowedTabs[0].id;
  const query = (sp.q ?? "").trim();
  const kindFilter =
    sp.kind === "sales" || sp.kind === "purchases" ? sp.kind : "all";
  const paymentFilter = sp.payment ?? "all";
  const activeFilter = sp.active ?? "all";
  const haveBalance = sp.haveBalance === "1" || sp.haveBalance === "on";
  const range = dateRange(sp.from, sp.to);

  const supplierWhere: Prisma.SupplierWhereInput = {
    accountId,
    isDeleted: false,
  };
  if (query) {
    supplierWhere.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { code: { contains: query, mode: "insensitive" } },
      { contactPerson: { contains: query, mode: "insensitive" } },
      { phone: { contains: query, mode: "insensitive" } },
    ];
  }
  if (activeFilter === "yes") supplierWhere.isActive = true;
  if (activeFilter === "no") supplierWhere.isActive = false;

  const cashWhere: Prisma.CashDrawerEntryWhereInput = {
    accountId,
    isDeleted: false,
  };
  if (range) cashWhere.asOfDate = range;
  if (query) {
    cashWhere.notes = { contains: query, mode: "insensitive" };
  }

  const [receiptsData, suppliers, cashDrawer] = await Promise.all([
    active === "receipts"
      ? loadAccountingReceipts(accountId, {
          q: query,
          kind: kindFilter,
          payment: paymentFilter,
          from: sp.from,
          to: sp.to,
        })
      : Promise.resolve(null),
    active === "suppliers"
      ? prisma.supplier.findMany({
          where: supplierWhere,
          orderBy: { name: "asc" },
          take: 300,
        })
      : Promise.resolve([]),
    active === "cashdrawer"
      ? prisma.cashDrawerEntry.findMany({
          where: cashWhere,
          orderBy: { asOfDate: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
  ]);

  const supplierBalanceMap = new Map<string, number>();
  if (active === "suppliers" && suppliers.length > 0) {
    const creditAgg = await prisma.purchaseInvoice.groupBy({
      by: ["supplierId"],
      where: {
        accountId,
        isDeleted: false,
        paymentMethod: "CREDIT",
        supplierId: { in: suppliers.map((s) => s.id) },
      },
      _sum: { totalAmount: true },
    });
    for (const row of creditAgg) {
      if (row.supplierId) {
        supplierBalanceMap.set(row.supplierId, Number(row._sum.totalAmount ?? 0));
      }
    }
  }

  const supplierRows = suppliers
    .map((s) => ({ ...s, balance: supplierBalanceMap.get(s.id) ?? 0 }))
    .filter((s) => !haveBalance || s.balance > 0);

  const supplierActiveCount = supplierRows.filter((s) => s.isActive).length;
  const supplierInactiveCount = supplierRows.length - supplierActiveCount;
  const supplierHaveBalanceCount = supplierRows.filter((s) => s.balance > 0).length;
  const supplierTotalBalance = supplierRows.reduce((sum, s) => sum + s.balance, 0);

  const receiptRows: AccountingReceiptRow[] = receiptsData?.rows ?? [];
  const analysisReceiptCount = receiptsData?.analysis.count ?? 0;
  const analysisSalesTotal = receiptsData?.analysis.salesTotal ?? 0;
  const analysisPurchasesTotal = receiptsData?.analysis.purchasesTotal ?? 0;
  const salesProfit = receiptsData?.analysis.salesProfit ?? 0;
  const grossProfit = receiptsData?.analysis.grossProfit ?? 0;

  const reportParams = new URLSearchParams();
  if (active === "suppliers") {
    reportParams.set("type", "suppliers");
    if (activeFilter !== "all") reportParams.set("active", activeFilter);
  } else {
    reportParams.set("type", "receipts");
    if (query) reportParams.set("q", query);
    if (kindFilter !== "all") reportParams.set("kind", kindFilter);
    if (paymentFilter !== "all") reportParams.set("payment", paymentFilter);
    if (sp.from) reportParams.set("from", sp.from);
    if (sp.to) reportParams.set("to", sp.to);
  }
  const reportHref = `/app/accounting/reports?${reportParams.toString()}`;

  const editId = (sp.edit ?? "").trim();
  const editingCash =
    active === "cashdrawer" && editId ? cashDrawer.find((c) => c.id === editId) ?? null : null;

  const cashRows =
    active === "cashdrawer" ? await buildCashDrawerTotals(accountId, cashDrawer) : [];

  const cashEditHref = (id: string) => {
    const params = new URLSearchParams();
    params.set("tab", "cashdrawer");
    if (sp.from) params.set("from", sp.from);
    if (sp.to) params.set("to", sp.to);
    if (query) params.set("q", query);
    params.set("edit", id);
    return `/app/accounting?${params.toString()}`;
  };

  const activeLabel = TABS.find((t) => t.id === active)?.label ?? "Receipts";

  return (
    <div>
      <PageHeader
        title={`Accounting · ${activeLabel}`}
        description="Sales receipts, purchases, suppliers, and cash drawer."
        actions={
          <>
            <Link href={reportHref}>
              <Button variant="secondary" icon={<IconReport />}>Report</Button>
            </Link>
            {active === "suppliers" ? <NewSupplierDialog /> : null}
            {active === "cashdrawer" ? (
              <FormDialog
                title="New opening balance"
                triggerLabel="+ New opening"
                action={setCashDrawerOpening}
                submitLabel="Save opening"
              >
                <CashOpeningFields />
              </FormDialog>
            ) : null}
          </>
        }
      />

      {active === "receipts" && (
        <>
          <ReceiptsFilterForm
            q={query}
            kind={kindFilter}
            payment={paymentFilter}
            from={sp.from ?? ""}
            to={sp.to ?? ""}
          />

          <SummaryStrip
            items={[
              { label: "Receipts count", value: analysisReceiptCount },
              { label: "Total sales", value: money(analysisSalesTotal) },
              {
                label: "Sales profit",
                value: money(salesProfit),
                tone: salesProfit > 0 ? "positive" : salesProfit < 0 ? "negative" : undefined,
              },
              { label: "Total purchases", value: money(analysisPurchasesTotal) },
              {
                label: "Gross profit",
                value: money(grossProfit),
                tone: grossProfit > 0 ? "positive" : grossProfit < 0 ? "negative" : undefined,
              },
            ]}
          />

          <AccountingReceiptsTable
            key={`${query}|${kindFilter}|${paymentFilter}|${sp.from ?? ""}|${sp.to ?? ""}`}
            rows={receiptRows}
          />
        </>
      )}

      {active === "suppliers" && (
        <>
          <form className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-4">
            <input type="hidden" name="tab" value="suppliers" />
            <h3 className="mb-3 font-[family-name:var(--font-display)] text-lg">Filters</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label htmlFor="supplier-q">Name, code, contact, or phone</Label>
                <Input
                  id="supplier-q"
                  name="q"
                  defaultValue={query}
                  placeholder="Search suppliers…"
                />
              </div>
              <div>
                <Label htmlFor="supplier-active">Status</Label>
                <Select id="supplier-active" name="active" defaultValue={activeFilter}>
                  <option value="all">All statuses</option>
                  <option value="yes">Active</option>
                  <option value="no">Inactive</option>
                </Select>
              </div>
              <div className="flex items-end">
                <label className="flex min-h-10 items-center gap-2 text-sm text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    name="haveBalance"
                    value="1"
                    defaultChecked={haveBalance}
                    className="size-4 rounded border-[var(--line)]"
                  />
                  Have balance
                </label>
              </div>
              <div className="flex items-end">
                <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                  Apply filters
                </Button>
              </div>
            </div>
          </form>

          <SummaryStrip
            items={[
              { label: "Suppliers", value: supplierRows.length },
              { label: "Active", value: supplierActiveCount },
              { label: "Inactive", value: supplierInactiveCount },
              { label: "Have Balance", value: supplierHaveBalanceCount },
              { label: "Total Balance", value: money(supplierTotalBalance) },
            ]}
          />

          <div className="mb-6 space-y-4 sm:space-y-6">
            <DataTable
              columns={["Code", "Supplier Name", "Contact Person Name", "Phone", "Balance", "Active"]}
              empty={supplierRows.length === 0}
            >
              {supplierRows.map((s) => (
                <Tr key={s.id} href={`/app/accounting/suppliers/${s.id}`}>
                  <Td className="font-mono text-xs">{s.code}</Td>
                  <Td wrap className="font-medium">
                    {s.name}
                  </Td>
                  <Td wrap>{s.contactPerson ?? "—"}</Td>
                  <Td>{s.phone ?? "—"}</Td>
                  <Td>{money(s.balance)}</Td>
                  <Td>{s.isActive ? "Yes" : "No"}</Td>
                </Tr>
              ))}
            </DataTable>
          </div>
        </>
      )}

      {active === "cashdrawer" && (
        <div>
          <div className="min-w-0">
            <form className="mb-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
              <input type="hidden" name="tab" value="cashdrawer" />
              <Input name="from" type="date" defaultValue={sp.from ?? ""} />
              <Input name="to" type="date" defaultValue={sp.to ?? ""} />
              <Input name="q" defaultValue={query} placeholder="Search notes…" />
              <Button type="submit" variant="secondary">
                Apply filters
              </Button>
            </form>

            <DataTable
              columns={[
                "As of",
                "Opening",
                "Total with Sales",
                "Grand Total (Sales+Purchases)",
                "Notes",
              ]}
              empty={cashRows.length === 0}
            >
              {cashRows.map((c) => (
                <Tr
                  key={c.id}
                  href={cashEditHref(c.id)}
                  className={
                    editingCash?.id === c.id
                      ? "bg-[var(--brand-soft)]"
                      : undefined
                  }
                >
                  <Td>{formatDate(c.asOfDate)}</Td>
                  <Td>{money(c.openingAmount)}</Td>
                  <Td>{money(c.totalWithSales)}</Td>
                  <Td className="font-semibold">{money(c.grandTotal)}</Td>
                  <Td wrap>{c.notes ?? "—"}</Td>
                </Tr>
              ))}
            </DataTable>
          </div>
          {editingCash ? (
            <FormDialog
              key={editingCash.id}
              title="Edit opening balance"
              hideTrigger
              defaultOpen
              closeHref="/app/accounting?tab=cashdrawer"
              action={updateCashDrawerEntry}
              submitLabel="Update opening"
              footerExtra={<DeleteCashDrawerButton id={editingCash.id} />}
            >
              <input type="hidden" name="id" value={editingCash.id} />
              <CashOpeningFields entry={editingCash} />
            </FormDialog>
          ) : null}
        </div>
      )}
    </div>
  );
}

function CashOpeningFields({
  entry,
}: {
  entry?: { asOfDate: Date; openingAmount: Prisma.Decimal; notes: string | null } | null;
}) {
  return (
    <>
      <div>
        <Label htmlFor="asOfDate">Date</Label>
        <Input
          id="asOfDate"
          name="asOfDate"
          type="date"
          defaultValue={(entry?.asOfDate ?? new Date()).toISOString().slice(0, 10)}
          required
        />
      </div>
      <div>
        <Label htmlFor="openingAmount">Opening amount</Label>
        <Input
          id="openingAmount"
          name="openingAmount"
          type="number"
          step="0.01"
          required
          defaultValue={entry ? Number(entry.openingAmount) : undefined}
        />
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <TextArea id="notes" name="notes" rows={3} defaultValue={entry?.notes ?? ""} />
      </div>
    </>
  );
}

function NewSupplierDialog() {
  return (
    <FormDialog
      title="New supplier"
      description="Code is assigned automatically."
      triggerLabel="+ New supplier"
      action={createSupplier}
      submitLabel="Save supplier"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="name">Supplier Name</Label>
          <Input id="name" name="name" required />
        </div>
        <div>
          <Label htmlFor="contactPerson">Contact Person Name</Label>
          <Input id="contactPerson" name="contactPerson" />
        </div>
        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" name="phone" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="address">Address</Label>
          <TextArea id="address" name="address" rows={2} />
        </div>
      </div>
    </FormDialog>
  );
}
