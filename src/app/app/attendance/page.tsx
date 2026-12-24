import { PageHeader } from "@/components/page-header";
import { SummaryStrip } from "@/components/summary-strip";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { AttendanceEntryFields } from "@/components/attendance-entry-fields";
import { AttendanceTable, type AttendanceRow } from "@/components/attendance-table";
import { createAttendance, updateAttendance } from "@/app/actions/attendance";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  attendanceDateFromInput,
  attendanceDateInputValue,
  formatAttendanceDate,
  remainingDaysOn,
} from "@/lib/attendance";
import { Prisma } from "@prisma/client";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; edit?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.attendanceData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const from = sp.from ? attendanceDateFromInput(sp.from) : null;
  const to = sp.to ? attendanceDateFromInput(sp.to) : null;
  const editId = (sp.edit ?? "").trim();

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

  const [attendances, customers] = await Promise.all([
    prisma.attendance.findMany({
      where,
      orderBy: [{ attendanceDate: "desc" }, { createdAt: "desc" }],
      take: 500,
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
    prisma.customer.findMany({
      where: { accountId, isDeleted: false, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        subscriptionName: true,
        subscriptionExpiryDate: true,
        subscriptionSessionsLeft: true,
      },
    }),
  ]);

  // Sessions remaining after each attendance = plan sessions − attendances counted up to and including it.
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

  const keepParams = new URLSearchParams();
  if (sp.from) keepParams.set("from", sp.from);
  if (sp.to) keepParams.set("to", sp.to);
  if (query) keepParams.set("q", query);
  const listHref = `/app/attendance${keepParams.size ? `?${keepParams.toString()}` : ""}`;
  const editHref = (id: string) => {
    const params = new URLSearchParams(keepParams);
    params.set("edit", id);
    return `/app/attendance?${params.toString()}`;
  };

  const rows: AttendanceRow[] = attendances.map((a) => {
    const plan = a.customerSubscription;
    let remainingLabel = "—";
    let remainingSort = -1_000_000;
    let expired = false;
    if (plan?.planType === "SESSIONS") {
      const left = Math.max(0, (plan.totalSessions ?? 0) - (sessionOrder.get(a.id) ?? 0));
      remainingLabel = `${left} ${left === 1 ? "session" : "sessions"}`;
      remainingSort = left;
    } else if (plan?.expiryDate) {
      const days = remainingDaysOn(plan.expiryDate, a.attendanceDate);
      expired = days < 0;
      remainingLabel = expired ? "Expired" : `${days} ${days === 1 ? "day" : "days"}`;
      remainingSort = days;
    }
    return {
      id: a.id,
      customerName: a.customer.name,
      dateLabel: formatAttendanceDate(a.attendanceDate),
      dateSort: attendanceDateInputValue(a.attendanceDate),
      planLabel: plan?.subscriptionName ?? "—",
      remainingLabel,
      remainingSort,
      expired,
      editHref: editHref(a.id),
    };
  });

  const editing = editId ? attendances.find((a) => a.id === editId) ?? null : null;
  const uniqueCustomers = new Set(attendances.map((a) => a.customerId)).size;

  return (
    <div>
      <PageHeader
        title="Attendance Sheet"
        description="Record member attendance and track remaining sessions or days."
        actions={
          <FormDialog
            title="Add attendance"
            description="Record attendance for one or more customers on a day."
            triggerLabel="+ Add attendance"
            action={createAttendance}
            submitLabel="Save attendance"
            size="lg"
          >
            <AttendanceEntryFields
              customers={customers.map((c) => ({
                id: c.id,
                name: c.name,
                code: c.code,
                planLabel: c.subscriptionName
                  ? c.subscriptionSessionsLeft != null
                    ? `${c.subscriptionName} · ${c.subscriptionSessionsLeft} left`
                    : c.subscriptionName
                  : null,
              }))}
            />
          </FormDialog>
        }
      />

      <form className="mb-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="from">From</Label>
          <Input id="from" name="from" type="date" defaultValue={sp.from ?? ""} />
        </div>
        <div>
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="date" defaultValue={sp.to ?? ""} />
        </div>
        <div>
          <Label htmlFor="q">Customer</Label>
          <Input id="q" name="q" defaultValue={query} placeholder="Name, code, or phone…" />
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="secondary" className="w-full sm:w-auto">
            Apply filters
          </Button>
        </div>
      </form>

      <SummaryStrip
        items={[
          { label: "Attendance records", value: attendances.length },
          { label: "Customers", value: uniqueCustomers },
        ]}
      />

      <div className="mb-6">
        <AttendanceTable rows={rows} editingId={editing?.id ?? null} />
      </div>

      {editing ? (
        <FormDialog
          key={editing.id}
          title="Edit attendance"
          description={editing.customer.name}
          hideTrigger
          defaultOpen
          closeHref={listHref}
          action={updateAttendance}
          submitLabel="Save changes"
        >
          <input type="hidden" name="id" value={editing.id} />
          <div>
            <Label htmlFor="edit-customer">Customer</Label>
            <Select id="edit-customer" name="customerId" defaultValue={editing.customerId}>
              {customers.some((c) => c.id === editing.customerId) ? null : (
                <option value={editing.customerId}>{editing.customer.name}</option>
              )}
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="edit-date">Date</Label>
            <Input
              id="edit-date"
              name="attendanceDate"
              type="date"
              defaultValue={attendanceDateInputValue(editing.attendanceDate)}
              required
            />
          </div>
          <div>
            <Label htmlFor="edit-notes">Notes</Label>
            <TextArea id="edit-notes" name="notes" rows={2} defaultValue={editing.notes ?? ""} />
          </div>
        </FormDialog>
      ) : null}
    </div>
  );
}
