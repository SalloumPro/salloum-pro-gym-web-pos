"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ExpenseFrequency,
  InventoryTxnType,
  PaymentMethod,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  nextExpenseNumber,
  nextPurchaseNumber,
  nextSupplierCode,
} from "@/lib/codes";

function parsePaymentMethod(raw: string): PaymentMethod {
  return (Object.values(PaymentMethod) as string[]).includes(raw)
    ? (raw as PaymentMethod)
    : PaymentMethod.CASH;
}

function parseExpenseFrequency(raw: string): ExpenseFrequency {
  return (Object.values(ExpenseFrequency) as string[]).includes(raw)
    ? (raw as ExpenseFrequency)
    : ExpenseFrequency.MONTHLY;
}

function revalidateAccounting(paths: string[] = []) {
  revalidatePath("/app/accounting");
  for (const path of paths) revalidatePath(path);
}

export async function createExpense(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.expensesData);
  const accountId = session.user.accountId;
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim() || "General";
  const amount = Number(formData.get("amount") ?? 0);
  if (!description || !(amount > 0)) throw new Error("Description and amount required");

  const expenseDateRaw = String(formData.get("expenseDate") ?? "").trim();
  const expenseDate = expenseDateRaw ? new Date(expenseDateRaw) : new Date();
  if (Number.isNaN(expenseDate.getTime())) throw new Error("Invalid expense date");

  await prisma.expense.create({
    data: {
      accountId,
      expenseNumber: await nextExpenseNumber(accountId),
      expenseDate,
      category,
      description,
      amount,
      frequency: parseExpenseFrequency(String(formData.get("frequency") ?? "MONTHLY")),
      paymentMethod: parsePaymentMethod(String(formData.get("paymentMethod") ?? "CASH")),
      recordedByUserId: session.user.id,
      notes: String(formData.get("notes") ?? "").trim() || null,
      createdBy: session.user.id,
    },
  });

  revalidateAccounting();
}

export async function updateExpense(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.expensesData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim() || "General";
  const amount = Number(formData.get("amount") ?? 0);
  if (!id || !description || !(amount > 0)) {
    throw new Error("Description and amount required");
  }

  const expenseDateRaw = String(formData.get("expenseDate") ?? "").trim();
  const expenseDate = expenseDateRaw ? new Date(expenseDateRaw) : new Date();
  if (Number.isNaN(expenseDate.getTime())) throw new Error("Invalid expense date");

  const existing = await prisma.expense.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!existing) throw new Error("Expense not found");

  await prisma.expense.update({
    where: { id },
    data: {
      expenseDate,
      category,
      description,
      amount,
      frequency: parseExpenseFrequency(String(formData.get("frequency") ?? "MONTHLY")),
      paymentMethod: parsePaymentMethod(String(formData.get("paymentMethod") ?? "CASH")),
      notes: String(formData.get("notes") ?? "").trim() || null,
      updatedBy: session.user.id,
    },
  });

  revalidateAccounting([`/app/accounting/expenses/${id}`]);
}

export async function softDeleteExpense(id: string) {
  const session = await requirePermission(PERMISSIONS.expensesData);
  const accountId = session.user.accountId;
  const existing = await prisma.expense.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!existing) throw new Error("Expense not found");

  await prisma.expense.update({
    where: { id },
    data: { isDeleted: true, updatedBy: session.user.id },
  });

  revalidateAccounting();
  redirect("/app/accounting?tab=expenses");
}

export async function createSupplier(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.suppliersData);
  const accountId = session.user.accountId;
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name required");

  const codeRaw = String(formData.get("code") ?? "").trim();
  const code = codeRaw || (await nextSupplierCode(accountId));

  await prisma.supplier.create({
    data: {
      accountId,
      code,
      name,
      contactPerson: String(formData.get("contactPerson") ?? "").trim() || null,
      phone: String(formData.get("phone") ?? "").trim() || null,
      email: String(formData.get("email") ?? "").trim() || null,
      address: String(formData.get("address") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      createdBy: session.user.id,
    },
  });

  revalidateAccounting();
}

export async function updateSupplier(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.suppliersData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) throw new Error("Name required");

  const existing = await prisma.supplier.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!existing) throw new Error("Supplier not found");

  await prisma.supplier.update({
    where: { id },
    data: {
      name,
      contactPerson: String(formData.get("contactPerson") ?? "").trim() || null,
      phone: String(formData.get("phone") ?? "").trim() || null,
      email: String(formData.get("email") ?? "").trim() || null,
      address: String(formData.get("address") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      isActive: formData.get("isActive") === "on",
      updatedBy: session.user.id,
    },
  });

  revalidateAccounting([`/app/accounting/suppliers/${id}`]);
}

export async function softDeleteSupplier(id: string) {
  const session = await requirePermission(PERMISSIONS.suppliersData);
  const accountId = session.user.accountId;
  const existing = await prisma.supplier.findFirst({
    where: { id, accountId, isDeleted: false },
    select: {
      id: true,
      _count: {
        select: {
          purchaseInvoices: { where: { isDeleted: false } },
        },
      },
    },
  });
  if (!existing) throw new Error("Supplier not found");
  if (existing._count.purchaseInvoices > 0) {
    throw new Error("Cannot delete a supplier that has purchases");
  }

  await prisma.supplier.update({
    where: { id },
    data: { isDeleted: true, updatedBy: session.user.id },
  });

  revalidateAccounting();
  redirect("/app/accounting?tab=suppliers");
}

export async function setCashDrawerOpening(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.cashDrawer);
  const accountId = session.user.accountId;
  const openingAmount = Number(formData.get("openingAmount") ?? 0);
  if (!Number.isFinite(openingAmount)) throw new Error("Opening amount required");

  const asOfDate = new Date(String(formData.get("asOfDate") ?? new Date().toISOString()));
  if (Number.isNaN(asOfDate.getTime())) throw new Error("Invalid date");

  await prisma.cashDrawerEntry.create({
    data: {
      accountId,
      asOfDate,
      openingAmount,
      notes: String(formData.get("notes") ?? "").trim() || null,
      recordedByUserId: session.user.id,
      createdBy: session.user.id,
    },
  });

  revalidateAccounting();
}

export async function updateCashDrawerEntry(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.cashDrawer);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "").trim();
  const openingAmount = Number(formData.get("openingAmount") ?? 0);
  if (!id) throw new Error("Cash drawer entry not found");
  if (!Number.isFinite(openingAmount)) throw new Error("Opening amount required");

  const asOfDate = new Date(String(formData.get("asOfDate") ?? ""));
  if (Number.isNaN(asOfDate.getTime())) throw new Error("Invalid date");

  const existing = await prisma.cashDrawerEntry.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!existing) throw new Error("Cash drawer entry not found");

  await prisma.cashDrawerEntry.update({
    where: { id },
    data: {
      asOfDate,
      openingAmount,
      notes: String(formData.get("notes") ?? "").trim() || null,
      updatedBy: session.user.id,
    },
  });

  revalidateAccounting();
  redirect("/app/accounting?tab=cashdrawer");
}

export async function softDeleteCashDrawerEntry(id: string) {
  const session = await requirePermission(PERMISSIONS.cashDrawer);
  const accountId = session.user.accountId;
  const existing = await prisma.cashDrawerEntry.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!existing) throw new Error("Cash drawer entry not found");

  await prisma.cashDrawerEntry.update({
    where: { id },
    data: { isDeleted: true, updatedBy: session.user.id },
  });

  revalidateAccounting();
  redirect("/app/accounting?tab=cashdrawer");
}

export type PurchaseLineInput = {
  kind: "item" | "other";
  id: string;
  name?: string;
  quantity: number;
  unitCost: number;
};

export type PurchaseInput = {
  supplierId: string | null;
  paymentMethod: "CASH" | "WISH" | "CREDIT";
  invoiceDate?: string | null;
  invoiceId?: string | null;
  lines: PurchaseLineInput[];
};

type PurchaseTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function reversePurchaseStock(
  tx: PurchaseTx,
  accountId: string,
  userId: string,
  invoice: {
    id: string;
    invoiceNumber: string;
    details: Array<{ itemId: string | null; quantity: unknown; unitCost: unknown }>;
  },
) {
  for (const detail of invoice.details) {
    if (!detail.itemId) continue;
    const item = await tx.item.findFirst({
      where: { id: detail.itemId, accountId },
      select: { id: true, trackStock: true },
    });
    if (!item?.trackStock) continue;
    const qty = Number(detail.quantity);
    await tx.item.update({
      where: { id: item.id },
      data: { stockQuantity: { decrement: qty } },
    });
    await tx.inventoryTransaction.create({
      data: {
        accountId,
        itemId: item.id,
        txnType: InventoryTxnType.ADJUSTMENT,
        quantity: -qty,
        unitCost: Number(detail.unitCost),
        referenceType: "PurchaseInvoice",
        referenceId: invoice.id,
        notes: `Void purchase ${invoice.invoiceNumber}`,
        createdBy: userId,
      },
    });
  }
}

export async function savePurchaseAction(input: PurchaseInput) {
  const session = await requirePermission(PERMISSIONS.addPurchases);
  const accountId = session.user.accountId;
  const userId = session.user.id;

  if (!input.lines?.length) throw new Error("Cart is empty");

  const supplierId = input.supplierId?.trim() || null;
  const paymentMethod =
    input.paymentMethod === "WISH" || input.paymentMethod === "CREDIT"
      ? (input.paymentMethod as PaymentMethod)
      : PaymentMethod.CASH;
  if (paymentMethod === PaymentMethod.CREDIT && !supplierId) {
    throw new Error("Credit purchase requires a supplier");
  }

  const invoiceDate = input.invoiceDate?.trim() ? new Date(input.invoiceDate) : new Date();
  if (Number.isNaN(invoiceDate.getTime())) throw new Error("Invalid purchase date/time");

  if (supplierId) {
    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, accountId, isDeleted: false },
      select: { id: true },
    });
    if (!supplier) throw new Error("Supplier not found");
  }

  const itemIds = input.lines.filter((l) => l.kind === "item").map((l) => l.id);
  const items = await prisma.item.findMany({
    where: { id: { in: itemIds }, accountId, isDeleted: false },
  });
  const itemById = new Map(items.map((i) => [i.id, i]));

  let subTotal = 0;
  const detailRows = input.lines.map((line, index) => {
    const quantity = Number(line.quantity);
    const unitCost = Number(line.unitCost);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error("Quantity must be greater than zero");
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) throw new Error("Enter a valid cost");
    const lineTotal = quantity * unitCost;
    subTotal += lineTotal;

    if (line.kind === "item") {
      const item = itemById.get(line.id);
      if (!item) throw new Error("Item not found");
      return {
        accountId,
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        barcode: item.barcode,
        unitName: item.unitName,
        quantity,
        unitCost,
        lineTotal,
        lineNumber: index + 1,
      };
    }

    const name = (line.name ?? "").trim();
    if (!name) throw new Error("Enter a description for the other line");
    return {
      accountId,
      itemId: null,
      itemSku: "OTHER",
      itemName: name,
      barcode: null,
      unitName: "PCS",
      quantity,
      unitCost,
      lineTotal,
      lineNumber: index + 1,
    };
  });

  const editingId = input.invoiceId?.trim() || null;
  const existing = editingId
    ? await prisma.purchaseInvoice.findFirst({
        where: { id: editingId, accountId, isDeleted: false },
        include: { details: { where: { isDeleted: false } } },
      })
    : null;
  if (editingId && !existing) throw new Error("Purchase not found");

  const invoiceNumber = existing?.invoiceNumber ?? (await nextPurchaseNumber(accountId));

  const saved = await prisma.$transaction(async (tx) => {
    let invoiceId: string;
    const header = {
      invoiceDate,
      supplierId,
      subTotal,
      totalAmount: subTotal,
      paidAmount: paymentMethod === PaymentMethod.CREDIT ? 0 : subTotal,
      paymentMethod,
    };

    if (existing) {
      await reversePurchaseStock(tx, accountId, userId, existing);
      await tx.purchaseDetail.updateMany({
        where: { purchaseInvoiceId: existing.id, isDeleted: false },
        data: { isDeleted: true },
      });
      await tx.purchaseInvoice.update({
        where: { id: existing.id },
        data: {
          ...header,
          updatedBy: userId,
          details: { create: detailRows },
        },
      });
      invoiceId = existing.id;
    } else {
      const created = await tx.purchaseInvoice.create({
        data: {
          accountId,
          invoiceNumber,
          ...header,
          createdBy: userId,
          details: { create: detailRows },
        },
      });
      invoiceId = created.id;
    }

    for (const row of detailRows) {
      if (!row.itemId) continue;
      const item = itemById.get(row.itemId)!;
      if (item.trackStock) {
        await tx.item.update({
          where: { id: item.id },
          data: { stockQuantity: { increment: row.quantity } },
        });
        await tx.inventoryTransaction.create({
          data: {
            accountId,
            itemId: item.id,
            txnType: InventoryTxnType.PURCHASE,
            quantity: row.quantity,
            unitCost: row.unitCost,
            referenceType: "PurchaseInvoice",
            referenceId: invoiceId,
            notes: `Purchase ${invoiceNumber}`,
            createdBy: userId,
          },
        });
      }
      if (row.unitCost > 0) {
        await tx.item.update({
          where: { id: item.id },
          data: { costPrice: row.unitCost, updatedBy: userId },
        });
      }
    }

    return { id: invoiceId, invoiceNumber };
  });

  revalidateAccounting(["/app/items", "/app/accounting/purchases"]);
  return { ok: true as const, ...saved };
}

export async function createSupplierQuick(input: {
  name: string;
  phone?: string;
  contactPerson?: string;
  address?: string;
}) {
  const session = await requirePermission(PERMISSIONS.suppliersData);
  const accountId = session.user.accountId;
  const name = input.name.trim();
  if (!name) return { ok: false as const, error: "Supplier name is required" };

  const supplier = await prisma.supplier.create({
    data: {
      accountId,
      code: await nextSupplierCode(accountId),
      name,
      phone: input.phone?.trim() || null,
      contactPerson: input.contactPerson?.trim() || null,
      address: input.address?.trim() || null,
      createdBy: session.user.id,
    },
    select: { id: true, code: true, name: true },
  });

  revalidateAccounting(["/app/accounting/purchases"]);
  return { ok: true as const, ...supplier };
}

export async function deletePurchaseAction(id: string) {
  const invoiceNumber = await deletePurchaseRecord(id);
  revalidateAccounting(["/app/items", "/app/accounting/purchases"]);
  return { ok: true as const, invoiceNumber };
}

export async function softDeletePurchase(id: string) {
  await deletePurchaseRecord(id);
  revalidateAccounting(["/app/items", "/app/accounting/purchases"]);
  redirect("/app/accounting/purchases");
}

export async function deletePurchasesAction(ids: string[]) {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  for (const id of unique) await deletePurchaseRecord(id);
  revalidateAccounting(["/app/items"]);
  return { ok: true as const, count: unique.length };
}

async function deletePurchaseRecord(id: string) {
  const session = await requirePermission(PERMISSIONS.addPurchases);
  const accountId = session.user.accountId;

  const invoice = await prisma.purchaseInvoice.findFirst({
    where: { id, accountId, isDeleted: false },
    include: {
      details: { where: { isDeleted: false } },
    },
  });
  if (!invoice) throw new Error("Purchase not found");

  await prisma.$transaction(async (tx) => {
    await reversePurchaseStock(tx, accountId, session.user.id, invoice);
    await tx.purchaseDetail.updateMany({
      where: { purchaseInvoiceId: invoice.id, accountId },
      data: { isDeleted: true },
    });
    await tx.purchaseInvoice.update({
      where: { id: invoice.id },
      data: { isDeleted: true, updatedBy: session.user.id },
    });
  });

  return invoice.invoiceNumber;
}

export type SaveAccountingState = { ok: true } | { ok: false; error: string } | null;

export async function saveExpenseForm(
  _prev: SaveAccountingState,
  formData: FormData,
): Promise<SaveAccountingState> {
  try {
    const id = String(formData.get("id") ?? "").trim();
    if (id) await updateExpense(formData);
    else await createExpense(formData);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save expense",
    };
  }
}

export async function saveSupplierForm(
  _prev: SaveAccountingState,
  formData: FormData,
): Promise<SaveAccountingState> {
  try {
    const id = String(formData.get("id") ?? "").trim();
    if (id) await updateSupplier(formData);
    else await createSupplier(formData);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save supplier",
    };
  }
}
