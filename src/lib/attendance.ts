import type { Prisma, PrismaClient } from "@prisma/client";

type Db = Prisma.TransactionClient | PrismaClient;

const DAY_MS = 24 * 60 * 60 * 1000;

export function subscriptionSessionsLeft(s: {
  planType: string;
  totalSessions: number | null;
  _count: { attendances: number };
}) {
  if (s.planType !== "SESSIONS") return null;
  return Math.max(0, (s.totalSessions ?? 0) - s._count.attendances);
}

/** Attendance is a calendar day; stored at UTC noon so it never shifts across time zones. */
export function attendanceDateFromInput(raw: string) {
  const ymd = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function attendanceDateInputValue(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function formatAttendanceDate(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
}

/** Whole days left on a duration plan as of the attendance day; negative once expired. */
export function remainingDaysOn(expiryDate: Date, attendanceDate: Date) {
  const dayStart = new Date(`${attendanceDateInputValue(attendanceDate)}T00:00:00.000Z`);
  return Math.round((expiryDate.getTime() - dayStart.getTime()) / DAY_MS);
}

/** The customer plan an attendance on `attendanceDate` counts against (latest plan started by then). */
export async function findPlanForAttendance(
  db: Db,
  accountId: string,
  customerId: string,
  attendanceDate: Date,
) {
  const endOfDay = new Date(`${attendanceDateInputValue(attendanceDate)}T23:59:59.999Z`);
  return db.customerSubscription.findFirst({
    where: { accountId, customerId, isDeleted: false, createdAt: { lte: endOfDay } },
    orderBy: { createdAt: "desc" },
  });
}

export async function usedSessions(db: Db, customerSubscriptionId: string, excludeAttendanceId?: string) {
  return db.attendance.count({
    where: {
      customerSubscriptionId,
      isDeleted: false,
      ...(excludeAttendanceId ? { id: { not: excludeAttendanceId } } : {}),
    },
  });
}

/** Recomputes `Customer.subscriptionSessionsLeft` from the customer's current plan. */
export async function syncCustomerSessionsLeft(db: Db, accountId: string, customerId: string) {
  const customer = await db.customer.findFirst({
    where: { id: customerId, accountId },
    select: { currentSubscriptionId: true },
  });
  if (!customer) return;

  const plan = customer.currentSubscriptionId
    ? await db.customerSubscription.findFirst({
        where: {
          accountId,
          customerId,
          subscriptionId: customer.currentSubscriptionId,
          isDeleted: false,
        },
        orderBy: { createdAt: "desc" },
      })
    : null;

  let sessionsLeft: number | null = null;
  if (plan?.planType === "SESSIONS") {
    const used = await usedSessions(db, plan.id);
    sessionsLeft = Math.max(0, (plan.totalSessions ?? 0) - used);
  }

  await db.customer.update({
    where: { id: customerId },
    data: { subscriptionSessionsLeft: sessionsLeft },
  });
}
