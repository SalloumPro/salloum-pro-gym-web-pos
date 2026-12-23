import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!session.user.isPlatform) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: {
      isDeleted: false,
      isActive: true,
      account: { isDeleted: false, isActive: true },
    },
    orderBy: [{ account: { name: "asc" } }, { displayName: "asc" }],
    select: {
      id: true,
      displayName: true,
      username: true,
      account: { select: { name: true, slug: true, isPlatform: true } },
    },
  });

  return NextResponse.json({ users });
}
