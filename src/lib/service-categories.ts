import { prisma } from "@/lib/prisma";

/** Category names already used by services for this account. */
export async function getServiceCategoryNames(accountId: string) {
  const rows = await prisma.category.findMany({
    where: {
      accountId,
      isDeleted: false,
      services: { some: { isDeleted: false } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}
