"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  attendanceDateFromInput,
  findPlanForAttendance,
  syncCustomerSessionsLeft,
  usedSessions,
} from "@/lib/attendance";

function revalidateAttendance(customerIds: string[]) {
  revalidatePath("/app/attendance");
  revalidatePath("/app/customers");
  revalidatePath("/app/subscriptions", "layout");
  for (const id of new Set(customerIds)) revalidatePath(`/app/customers/${id}`);
}

function parseDate(formData: FormData) {
  const date = attendanceDateFromInput(String(formData.get("attendanceDate") ?? ""));
  if (!date) throw new Error("Select a valid attendance date");
  return date;
}

export async function createAttendance(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.attendanceData);
  const accountId = session.user.accountId;
  const customerIds = [
    ...new Set(
      formData
        .getAll("customerIds")
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  ];
  if (customerIds.length === 0) throw new Error("Select at least one customer");
  const attendanceDate = parseDate(formData);
  const notes = String(formData.get("notes") ?? "").trim() || null;

  await prisma.$transaction(async (tx) => {
    const customers = await tx.customer.findMany({
      where: { id: { in: customerIds }, accountId, isDeleted: false },
      select: { id: true, name: true },
    });
    if (customers.length !== customerIds.length) throw new Error("Customer not found");

    const exhausted: string[] = [];
    const rows: { customerId: string; customerSubscriptionId: string | null }[] = [];
    for (const customer of customers) {
      const plan = await findPlanForAttendance(tx, accountId, customer.id, attendanceDate);
      if (plan?.planType === "SESSIONS") {
        const used = await usedSessions(tx, plan.id);
        if (used >= (plan.totalSessions ?? 0)) {
          exhausted.push(customer.name);
          continue;
        }
      }
      rows.push({ customerId: customer.id, customerSubscriptionId: plan?.id ?? null });
    }
    if (exhausted.length) {
      throw new Error(`No sessions left for: ${exhausted.join(", ")}`);
    }

    await tx.attendance.createMany({
      data: rows.map((r) => ({
        accountId,
        customerId: r.customerId,
        customerSubscriptionId: r.customerSubscriptionId,
        attendanceDate,
        notes,
        createdBy: session.user.id,
      })),
    });
    for (const r of rows) await syncCustomerSessionsLeft(tx, accountId, r.customerId);
  }, { timeout: 30_000 });

  revalidateAttendance(customerIds);
}

export async function updateAttendance(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.attendanceData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "").trim();
  const customerId = String(formData.get("customerId") ?? "").trim();
  if (!id) throw new Error("Attendance not found");
  if (!customerId) throw new Error("Select a customer");
  const attendanceDate = parseDate(formData);
  const notes = String(formData.get("notes") ?? "").trim() || null;

  const previousCustomerId = await prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findFirst({
      where: { id, accountId, isDeleted: false },
    });
    if (!existing) throw new Error("Attendance not found");
    const customer = await tx.customer.findFirst({
      where: { id: customerId, accountId, isDeleted: false },
      select: { id: true, name: true },
    });
    if (!customer) throw new Error("Customer not found");

    const plan = await findPlanForAttendance(tx, accountId, customer.id, attendanceDate);
    if (plan?.planType === "SESSIONS") {
      const used = await usedSessions(tx, plan.id, existing.id);
      if (used >= (plan.totalSessions ?? 0)) {
        throw new Error(`No sessions left for: ${customer.name}`);
      }
    }

    await tx.attendance.update({
      where: { id: existing.id },
      data: {
        customerId: customer.id,
        customerSubscriptionId: plan?.id ?? null,
        attendanceDate,
        notes,
        updatedBy: session.user.id,
      },
    });
    await syncCustomerSessionsLeft(tx, accountId, customer.id);
    if (existing.customerId !== customer.id) {
      await syncCustomerSessionsLeft(tx, accountId, existing.customerId);
    }
    return existing.customerId;
  });

  revalidateAttendance([customerId, previousCustomerId]);
}

export async function deleteAttendances(ids: string[]) {
  const session = await requirePermission(PERMISSIONS.attendanceData);
  const accountId = session.user.accountId;
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) throw new Error("Select at least one attendance");

  const customerIds = await prisma.$transaction(async (tx) => {
    const rows = await tx.attendance.findMany({
      where: { id: { in: unique }, accountId, isDeleted: false },
      select: { customerId: true },
    });
    await tx.attendance.updateMany({
      where: { id: { in: unique }, accountId, isDeleted: false },
      data: { isDeleted: true, updatedBy: session.user.id },
    });
    const affected = [...new Set(rows.map((r) => r.customerId))];
    for (const customerId of affected) {
      await syncCustomerSessionsLeft(tx, accountId, customerId);
    }
    return affected;
  });

  revalidateAttendance(customerIds);
  return { ok: true as const, count: unique.length };
}
