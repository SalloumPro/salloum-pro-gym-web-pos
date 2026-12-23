import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!session.user.isPlatform) {
    return NextResponse.json({ error: "Only Salloum can push notifications" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    message?: string;
    userIds?: string[];
  };

  const title = String(body.title ?? "").trim();
  const message = String(body.message ?? "").trim();
  if (!title || !message) {
    return NextResponse.json({ error: "Title and message are required" }, { status: 400 });
  }

  const selected = (body.userIds ?? []).filter(Boolean);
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

  if (!users.length) {
    return NextResponse.json({ error: "No recipients found" }, { status: 400 });
  }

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

  return NextResponse.json({ ok: true, count: total });
}
