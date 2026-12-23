import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bindTenantPrisma, prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.accountId) {
    await bindTenantPrisma(session.user.accountId);
  }

  const body = (await request.json().catch(() => ({}))) as {
    receiptId?: string;
    all?: boolean;
  };

  if (body.all) {
    await prisma.notificationReceipt.updateMany({
      where: {
        userId: session.user.id,
        readAt: null,
        isDeleted: false,
      },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  if (!body.receiptId) {
    return NextResponse.json({ error: "receiptId required" }, { status: 400 });
  }

  await prisma.notificationReceipt.updateMany({
    where: {
      id: body.receiptId,
      userId: session.user.id,
    },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
