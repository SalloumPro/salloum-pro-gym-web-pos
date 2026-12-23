import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const demo = await prisma.account.findFirst({ where: { slug: "demo-gym" } });
  if (demo) {
    const result = await prisma.user.updateMany({
      where: { accountId: demo.id, username: "admin" },
      data: { username: "demoadmin" },
    });
    console.log("renamed demo admin rows:", result.count);
  }

  const users = await prisma.user.findMany({
    select: { username: true, account: { select: { slug: true } } },
  });
  console.log(users);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
