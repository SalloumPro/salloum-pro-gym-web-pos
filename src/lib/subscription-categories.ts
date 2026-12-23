import { prisma } from "@/lib/prisma";

/** Category names already used by subscription plans for this account. */
export async function getSubscriptionCategoryNames(accountId: string) {
  const rows = await prisma.category.findMany({
    where: {
      accountId,
      isDeleted: false,
      subscriptions: { some: { isDeleted: false } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}
