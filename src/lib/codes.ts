import { prisma } from "@/lib/prisma";

export async function nextSequentialCode(
  accountId: string,
  prefix: string,
  countFn: () => Promise<number>,
) {
  const count = await countFn();
  return `${prefix}-${String(count + 1).padStart(4, "0")}`;
}

export async function nextItemSku(accountId: string) {
  return nextSequentialCode(accountId, "ITM", () =>
    prisma.item.count({ where: { accountId } }),
  );
}

export async function nextServiceCode(accountId: string) {
  return nextSequentialCode(accountId, "SVC", () =>
    prisma.service.count({ where: { accountId } }),
  );
}

export async function nextSubscriptionCode(accountId: string) {
  return nextSequentialCode(accountId, "SUB", () =>
    prisma.subscription.count({ where: { accountId } }),
  );
}

export async function nextCategoryCode(accountId: string) {
  return nextSequentialCode(accountId, "CAT", () =>
    prisma.category.count({ where: { accountId } }),
  );
}

export async function nextInvoiceNumber(accountId: string) {
  const count = await prisma.salesInvoice.count({ where: { accountId } });
  return `INV-${String(count + 1).padStart(6, "0")}`;
}

export async function nextExpenseNumber(accountId: string) {
  const count = await prisma.expense.count({ where: { accountId } });
  return `EXP-${String(count + 1).padStart(5, "0")}`;
}

export async function nextSupplierCode(accountId: string) {
  return nextSequentialCode(accountId, "SUP", () =>
    prisma.supplier.count({ where: { accountId } }),
  );
}

export async function nextPurchaseNumber(accountId: string) {
  const count = await prisma.purchaseInvoice.count({ where: { accountId } });
  return `PO-${String(count + 1).padStart(6, "0")}`;
}

export { ageFromDob } from "@/lib/age";

export function addDuration(from: Date, amount: number, unit: string) {
  const d = new Date(from);
  switch (unit) {
    case "HOUR":
      d.setHours(d.getHours() + amount);
      break;
    case "DAY":
      d.setDate(d.getDate() + amount);
      break;
    case "WEEK":
      d.setDate(d.getDate() + amount * 7);
      break;
    case "MONTH":
      d.setMonth(d.getMonth() + amount);
      break;
    case "YEAR":
      d.setFullYear(d.getFullYear() + amount);
      break;
    default:
      d.setDate(d.getDate() + amount);
  }
  return d;
}

export function parseBarcodes(raw: string) {
  return [
    ...new Set(
      raw
        .split(/[\n,;]+/)
        .map((b) => b.trim())
        .filter(Boolean),
    ),
  ];
}
