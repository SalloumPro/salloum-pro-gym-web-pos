import { prisma } from "@/lib/prisma";

/** Category names already used by items for this account. */
export async function getItemCategoryNames(accountId: string) {
  const rows = await prisma.category.findMany({
    where: {
      accountId,
      isDeleted: false,
      items: { some: { isDeleted: false } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}
