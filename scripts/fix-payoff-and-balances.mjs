import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

const candidates = await p.salesInvoice.findMany({
  where: {
    isDeleted: false,
    OR: [
      { notes: { equals: "Balance pay off" } },
      { details: { some: { itemSku: "PAYOFF", isDeleted: false } } },
    ],
  },
  select: {
    id: true,
    invoiceNumber: true,
    paymentMethod: true,
    customerId: true,
  },
});

let fixed = 0;
for (const row of candidates) {
  if (row.paymentMethod === "PAY_OFF") continue;
  await p.$executeRaw`
    UPDATE "SalesInvoice"
    SET "paymentMethod" = 'PAY_OFF'::"PaymentMethod"
    WHERE id = ${row.id}
  `;
  fixed += 1;
  console.log(`Fixed ${row.invoiceNumber}: ${row.paymentMethod} -> PAY_OFF`);
}
console.log("Fixed receipts:", fixed);

const customers = await p.customer.findMany({
  where: { isDeleted: false },
  select: { id: true, accountId: true, name: true },
});

for (const customer of customers) {
  const invoices = await p.salesInvoice.findMany({
    where: {
      accountId: customer.accountId,
      customerId: customer.id,
      isDeleted: false,
    },
    select: {
      paymentMethod: true,
      totalAmount: true,
      notes: true,
      details: {
        where: { isDeleted: false },
        select: { itemSku: true },
      },
    },
  });

  let credits = 0;
  let payoffs = 0;
  for (const invoice of invoices) {
    const amount = Number(invoice.totalAmount);
    const isPayOff =
      invoice.paymentMethod === "PAY_OFF" ||
      invoice.notes === "Balance pay off" ||
      invoice.details.some((d) => d.itemSku === "PAYOFF");
    if (isPayOff) {
      payoffs += amount;
      continue;
    }
    if (invoice.paymentMethod === "CREDIT") credits += amount;
  }
  const balance = credits - payoffs;
  await p.customer.update({
    where: { id: customer.id },
    data: { balance },
  });
  console.log(`${customer.name}: credits=${credits} payoffs=${payoffs} balance=${balance}`);
}

await p.$disconnect();
