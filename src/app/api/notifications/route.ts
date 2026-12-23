import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bindTenantPrisma, prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";

async function syncExpiredSubscriptionNotifications() {
  const now = new Date();
  const candidates = await prisma.customer.findMany({
    where: {
      isDeleted: false,
      isActive: true,
      subscriptionExpiryDate: { lt: now },
    },
    select: {
      id: true,
      accountId: true,
      name: true,
      code: true,
      subscriptionName: true,
      subscriptionExpiryDate: true,
      subscriptionExpiryNotifiedAt: true,
    },
    take: 50,
  });

  const due = candidates.filter((c) => {
    if (!c.subscriptionExpiryDate) return false;
    if (!c.subscriptionExpiryNotifiedAt) return true;
    return c.subscriptionExpiryNotifiedAt < c.subscriptionExpiryDate;
  });

  for (const customer of due) {
    const already = await prisma.notification.findFirst({
      where: {
        accountId: customer.accountId,
        kind: "subscription_expired",
        entityId: customer.id,
        isDeleted: false,
        createdAt: { gte: customer.subscriptionExpiryDate! },
      },
      select: { id: true },
    });
    if (already) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { subscriptionExpiryNotifiedAt: now },
      });
      continue;
    }

    const users = await prisma.user.findMany({
      where: {
        accountId: customer.accountId,
        isDeleted: false,
        isActive: true,
      },
      select: { id: true },
    });
    if (!users.length) continue;

    const sender =
      (await prisma.user.findFirst({
        where: {
          accountId: customer.accountId,
          isDeleted: false,
          isActive: true,
          role: { in: ["ADMIN", "MANAGER", "PLATFORM_ADMIN"] },
        },
        select: { id: true },
        orderBy: { createdAt: "asc" },
      })) ?? users[0];

    const plan = customer.subscriptionName ?? "membership";
    const expiry = formatDate(customer.subscriptionExpiryDate);

    await prisma.$transaction([
      prisma.notification.create({
        data: {
          accountId: customer.accountId,
          title: "Subscription expired",
          message: `${customer.name} (${customer.code}) — ${plan} expired on ${expiry}.`,
          kind: "subscription_expired",
          entityId: customer.id,
          createdByUserId: sender.id,
          receipts: {
            create: users.map((u) => ({
              accountId: customer.accountId,
              userId: u.id,
            })),
          },
        },
      }),
      prisma.customer.update({
        where: { id: customer.id },
        data: { subscriptionExpiryNotifiedAt: now },
      }),
    ]);
  }
}

async function syncAccountExpiryNotifications(accountId: string) {
  const account = await prisma.account.findFirst({
    where: { id: accountId, isDeleted: false, isActive: true },
    select: { id: true, name: true, expiresAt: true },
  });
  if (!account?.expiresAt) return;

  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((account.expiresAt.getTime() - now.getTime()) / msPerDay);
  if (daysLeft < 1 || daysLeft > 5) return;

  const expiryYmd = account.expiresAt.toISOString().slice(0, 10);
  const entityId = `${account.id}:${expiryYmd}:${daysLeft}`;

  const already = await prisma.notification.findFirst({
    where: {
      accountId: account.id,
      kind: "account_expiry_reminder",
      entityId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (already) return;

  const users = await prisma.user.findMany({
    where: {
      accountId: account.id,
      isDeleted: false,
      isActive: true,
    },
    select: { id: true },
  });
  if (!users.length) return;

  const sender =
    (await prisma.user.findFirst({
      where: {
        accountId: account.id,
        isDeleted: false,
        isActive: true,
        role: { in: ["ADMIN", "MANAGER", "PLATFORM_ADMIN"] },
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    })) ?? users[0];

  const expiryLabel = formatDate(account.expiresAt);
  const dayWord = daysLeft === 1 ? "day" : "days";

  await prisma.notification.create({
    data: {
      accountId: account.id,
      title: "Account expiring soon",
      message: `Your account (${account.name}) expires in ${daysLeft} ${dayWord} (${expiryLabel}). Please renew to avoid service interruption.`,
      kind: "account_expiry_reminder",
      entityId,
      createdByUserId: sender.id,
      receipts: {
        create: users.map((u) => ({
          accountId: account.id,
          userId: u.id,
        })),
      },
    },
  });
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.accountId) {
    await bindTenantPrisma(session.user.accountId);
  }

  try {
    await syncExpiredSubscriptionNotifications();
    if (session.user.accountId) {
      await syncAccountExpiryNotifications(session.user.accountId);
    }
  } catch {
    /* don't fail the inbox if sync fails */
  }

  const [receipts, unread] = await Promise.all([
    prisma.notificationReceipt.findMany({
      where: {
        userId: session.user.id,
        isDeleted: false,
        notification: { isDeleted: false },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        notification: {
          include: {
            createdBy: { select: { displayName: true, username: true } },
          },
        },
      },
    }),
    prisma.notificationReceipt.count({
      where: {
        userId: session.user.id,
        isDeleted: false,
        readAt: null,
        notification: { isDeleted: false },
      },
    }),
  ]);

  return NextResponse.json({
    canPush: Boolean(session.user.isPlatform),
    unread,
    notifications: receipts.map((r) => ({
      receiptId: r.id,
      id: r.notificationId,
      title: r.notification.title,
      message: r.notification.message,
      kind: r.notification.kind,
      createdAt: r.notification.createdAt.toISOString(),
      readAt: r.readAt?.toISOString() ?? null,
      from:
        r.notification.kind === "subscription_expired" ||
        r.notification.kind === "account_expiry_reminder"
          ? "System"
          : r.notification.createdBy.displayName || r.notification.createdBy.username,
    })),
  });
}
