import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { PrintButton } from "@/components/print-button";
import { ReportPrintShell } from "@/components/report-print-chrome";
import { AttendanceFilterForm } from "@/components/attendance-filter-form";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/format";
import {
  attendanceDateFromInput,
  attendanceDateInputValue,
  formatAttendanceDate,
  remainingDaysOn,
} from "@/lib/attendance";
import {
  getStoreReportBranding,
  compactReportFilters,
  reportDateRangeFilters,
} from "@/lib/store-branding";
import { Prisma } from "@prisma/client";

export default async function AttendanceReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; q?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.attendanceData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const from = sp.from ? attendanceDateFromInput(sp.from) : null;
  const to = sp.to ? attendanceDateFromInput(sp.to) : null;

  const where: Prisma.AttendanceWhereInput = { accountId, isDeleted: false };
  if (from || to) {
    where.attendanceDate = {
      ...(from ? { gte: new Date(`${attendanceDateInputValue(from)}T00:00:00.000Z`) } : {}),
      ...(to ? { lte: new Date(`${attendanceDateInputValue(to)}T23:59:59.999Z`) } : {}),
    };
  }
  if (query) {
    where.customer = {
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { code: { contains: query, mode: "insensitive" } },
        { phone: { contains: query, mode: "insensitive" } },
      ],
    };
  }

  const [attendances, branding] = await Promise.all([
    prisma.attendance.findMany({
      where,
      orderBy: [{ attendanceDate: "desc" }, { createdAt: "desc" }],
      take: 1000,
      include: {
        customer: { select: { id: true, name: true } },
        customerSubscription: {
          select: {
            id: true,
            subscriptionName: true,
            planType: true,
            totalSessions: true,
            expiryDate: true,
          },
        },
      },
    }),
    getStoreReportBranding(accountId),
  ]);

  const sessionPlanIds = [
    ...new Set(
      attendances
        .filter((a) => a.customerSubscription?.planType === "SESSIONS")
        .map((a) => a.customerSubscription!.id),
    ),
  ];
  const sessionOrder = new Map<string, number>();
  if (sessionPlanIds.length) {
    const planAttendances = await prisma.attendance.findMany({
      where: { customerSubscriptionId: { in: sessionPlanIds }, isDeleted: false },
      orderBy: [{ attendanceDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, customerSubscriptionId: true },
    });
    const counters = new Map<string, number>();
    for (const a of planAttendances) {
      const n = (counters.get(a.customerSubscriptionId!) ?? 0) + 1;
      counters.set(a.customerSubscriptionId!, n);
      sessionOrder.set(a.id, n);
    }
  }

  const rows = attendances.map((a) => {
    const plan = a.customerSubscription;
    let remainingLabel = "—";
    let expired = false;
    if (plan?.planType === "SESSIONS") {
      const left = Math.max(0, (plan.totalSessions ?? 0) - (sessionOrder.get(a.id) ?? 0));
      expired = left <= 0;
      remainingLabel = `${left} ${left === 1 ? "session" : "sessions"}`;
    } else if (plan?.expiryDate) {
      const days = remainingDaysOn(plan.expiryDate, a.attendanceDate);
      expired = days < 0;
      remainingLabel = expired ? "Expired" : `${days} ${days === 1 ? "day" : "days"}`;
    }
    return {
      id: a.id,
      customerName: a.customer.name,
      dateLabel: formatAttendanceDate(a.attendanceDate),
      planLabel: plan?.subscriptionName ?? "—",
      remainingLabel,
      expired,
      notes: a.notes ?? "",
    };
  });

  const keepParams = new URLSearchParams();
  if (sp.from) keepParams.set("from", sp.from);
  if (sp.to) keepParams.set("to", sp.to);
  if (query) keepParams.set("q", query);
  const backHref = `/app/attendance${keepParams.size ? `?${keepParams.toString()}` : ""}`;

  const uniqueCustomers = new Set(attendances.map((a) => a.customerId)).size;
  const expiredCount = rows.filter((r) => r.expired).length;
  const filters = compactReportFilters(
    ...reportDateRangeFilters(sp.from, sp.to),
    query ? `Customer: ${query}` : null,
  );

  return (
    <div>
      <PageHeader
        title="Attendance report"
        description="Printable attendance sheet with filters."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <PrintButton />
            <Link href={backHref}>
              <Button variant="outline" icon={<IconArrowLeft />}>
                Back
              </Button>
            </Link>
          </div>
        }
      />

      <AttendanceFilterForm
        from={sp.from ?? ""}
        to={sp.to ?? ""}
        q={query}
        className="no-print"
      />

      <ReportPrintShell title="Attendance report" filters={filters} branding={branding}>
        <DataTable
          columns={["Customer", "Date", "Plan", "Remaining", "Note"]}
          empty={rows.length === 0}
        >
          {rows.map((r) => (
            <Tr key={r.id} className={cn(r.expired && "bg-rose-500/15")}>
              <Td className="font-medium">{r.customerName}</Td>
              <Td>{r.dateLabel}</Td>
              <Td>{r.planLabel}</Td>
              <Td className={cn(r.expired && "font-semibold text-[var(--danger)]")}>
                {r.remainingLabel}
              </Td>
              <Td>{r.notes || "—"}</Td>
            </Tr>
          ))}
        </DataTable>

        <SummaryStrip
          variant="table"
          items={[
            { label: "Attendance records", value: rows.length },
            { label: "Customers", value: uniqueCustomers },
            { label: "Expired / 0 sessions", value: expiredCount },
          ]}
        />
      </ReportPrintShell>
    </div>
  );
}
