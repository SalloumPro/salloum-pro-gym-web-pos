"use server";

import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

export async function pushNotification(input: {
  title: string;
  message: string;
  userIds?: string[];
}) {
  const session = await requireSession();
  if (!session.user.isPlatform) {
    throw new Error("Only Salloum can push notifications");
  }

  const title = input.title.trim();
  const message = input.message.trim();
  if (!title || !message) throw new Error("Title and message are required");

  const selected = input.userIds?.filter(Boolean) ?? [];
  const users = selected.length
    ? await prisma.user.findMany({
        where: {
          isDeleted: false,
          isActive: true,
          id: { in: selected },
          account: { isDeleted: false, isActive: true },
        },
        select: { id: true, accountId: true },
      })
    : await prisma.user.findMany({
        where: {
          isDeleted: false,
          isActive: true,
          account: { isDeleted: false, isActive: true, isPlatform: false },
        },
        select: { id: true, accountId: true },
      });

  if (!users.length) throw new Error("No recipients found");

  const byAccount = new Map<string, string[]>();
  for (const u of users) {
    const list = byAccount.get(u.accountId) ?? [];
    list.push(u.id);
    byAccount.set(u.accountId, list);
  }

  let total = 0;
  for (const [accountId, userIds] of byAccount) {
    await prisma.notification.create({
      data: {
        accountId,
        title,
        message,
        kind: "manual",
        createdByUserId: session.user.id,
        receipts: {
          create: userIds.map((userId) => ({ accountId, userId })),
        },
      },
    });
    total += userIds.length;
  }

  return { ok: true as const, count: total };
}

export async function markNotificationRead(receiptId: string) {
  const session = await requireSession();
  await prisma.notificationReceipt.updateMany({
    where: {
      id: receiptId,
      userId: session.user.id,
    },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead() {
  const session = await requireSession();
  await prisma.notificationReceipt.updateMany({
    where: {
      userId: session.user.id,
      readAt: null,
      isDeleted: false,
    },
    data: { readAt: new Date() },
  });
}
