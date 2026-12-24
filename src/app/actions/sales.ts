"use server";

import { revalidatePath } from "next/cache";
import { PaymentMethod, Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { addDuration, nextInvoiceNumber } from "@/lib/codes";
import { syncCustomerSessionsLeft } from "@/lib/attendance";
import { canAccess } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";

export type SaleLineInput = {
  kind: "item" | "service" | "subscription" | "other";
  id: string;
  name?: string;
  quantity: number;
  unitPrice: number;
  startDate?: string;
  durationAmount?: number;
  durationUnit?: string;
  sessions?: number;
};

type SubscriptionForCustomer = {
  id: string;
  name: string;
  planType: "DURATION" | "SESSIONS";
  durationDays: number;
  durationUnit: string;
  sessions: number | null;
  startDate: Date;
};

type SaleInput = {
  customerId: string | null;
  paymentMethod: "CASH" | "WISH" | "CREDIT" | "OTHER" | "PAY_OFF";
  lines: SaleLineInput[];
  notes?: string;
  invoiceId?: string | null;
  invoiceDate?: string | null;
};

const BALANCE_PAYOFF_NOTES = "Balance pay off";

const DURATION_UNITS = new Set(["HOUR", "DAY", "WEEK", "MONTH", "YEAR"]);

function parseDurationUnit(raw: string | undefined, fallback: string) {
  const unit = (raw || fallback || "DAY").toUpperCase();
  return DURATION_UNITS.has(unit) ? unit : "DAY";
}

function parseInvoiceDate(raw: string | null | undefined) {
  if (!raw?.trim()) return new Date();
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid sale date/time");
  return d;
}

function parseStartDate(raw: string | undefined) {
  if (!raw?.trim()) return new Date();
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return new Date();
  return d;
}

function parsePayment(raw: string): PaymentMethod {
  // Pay-off receipts are stored as OTHER + notes/sku (avoids Prisma enum drift).
  if (raw === "PAY_OFF") return PaymentMethod.OTHER;
  if (
    raw === "WISH" ||
    raw === "CREDIT" ||
    raw === "CASH" ||
    raw === "CARD" ||
    raw === "BANK_TRANSFER" ||
    raw === "MIXED" ||
    raw === "OTHER"
  ) {
    return raw;
  }
  return PaymentMethod.CASH;
}

async function buildDetailRows(
  accountId: string,
  customerId: string | null,
  lines: SaleLineInput[],
) {
  const detailRows: Prisma.SalesDetailCreateWithoutSalesInvoiceInput[] = [];
  let subTotal = 0;
  let hasSubscription = false;
  let subscriptionForCustomer: SubscriptionForCustomer | null = null;

  for (const [index, line] of lines.entries()) {
    const qtyRaw = Number(line.quantity);
    if (!Number.isFinite(qtyRaw) || qtyRaw <= 0) {
      throw new Error("Quantity must be greater than zero");
    }
    const qty = qtyRaw;
    const accountConnect = { account: { connect: { id: accountId } } };
    const overridePrice = Number(line.unitPrice);

    if (line.kind === "item") {
      const item = await prisma.item.findFirst({
        where: { id: line.id, accountId, isDeleted: false, isActive: true },
      });
      if (!item) throw new Error("Item not found");
      const unitPrice = Number.isFinite(overridePrice) ? overridePrice : Number(item.salePrice);
      const lineTotal = unitPrice * qty;
      subTotal += lineTotal;
      detailRows.push({
        ...accountConnect,
        item: { connect: { id: item.id } },
        itemSku: item.sku,
        itemName: item.name,
        barcode: item.barcode,
        unitName: item.unitName,
        quantity: qty,
        unitPrice,
        unitCost: Number(item.costPrice),
        lineTotal,
        lineNumber: index + 1,
      });
    } else if (line.kind === "service") {
      const service = await prisma.service.findFirst({
        where: { id: line.id, accountId, isDeleted: false, isActive: true },
      });
      if (!service) throw new Error("Service not found");
      const unitPrice = Number.isFinite(overridePrice)
        ? overridePrice
        : Number(service.salePrice);
      const lineTotal = unitPrice * qty;
      subTotal += lineTotal;
      detailRows.push({
        ...accountConnect,
        service: { connect: { id: service.id } },
        itemSku: service.code,
        itemName: service.name,
        unitName: service.unitName,
        quantity: qty,
        unitPrice,
        unitCost: Number(service.costPrice),
        lineTotal,
        lineNumber: index + 1,
      });
    } else if (line.kind === "other") {
      const description = (line.name ?? "").trim();
      if (!description) throw new Error("Other line needs a description");
      if (!Number.isFinite(overridePrice) || overridePrice < 0) {
        throw new Error("Enter a valid price for the other line");
      }
      const unitPrice = overridePrice;
      const lineTotal = unitPrice * qty;
      subTotal += lineTotal;
      detailRows.push({
        ...accountConnect,
        itemSku: "OTHER",
        itemName: description,
        unitName: "OTH",
        quantity: qty,
        unitPrice,
        unitCost: 0,
        lineTotal,
        lineNumber: index + 1,
      });
    } else {
      const plan = await prisma.subscription.findFirst({
        where: { id: line.id, accountId, isDeleted: false, isActive: true },
      });
      if (!plan) throw new Error("Subscription plan not found");
      if (!customerId) throw new Error("Customer required for subscription sales");
      const unitPrice = Number.isFinite(overridePrice) ? overridePrice : Number(plan.salePrice);
      const lineTotal = unitPrice * qty;
      subTotal += lineTotal;
      hasSubscription = true;
      const durationAmount = Number(line.durationAmount);
      const sessions = Number(line.sessions);
      subscriptionForCustomer = {
        id: plan.id,
        name: plan.name,
        planType: plan.planType,
        durationDays:
          Number.isFinite(durationAmount) && durationAmount > 0
            ? Math.floor(durationAmount)
            : plan.durationDays,
        durationUnit: parseDurationUnit(line.durationUnit, plan.durationUnit),
        sessions:
          plan.planType === "SESSIONS"
            ? Number.isFinite(sessions) && sessions > 0
              ? Math.floor(sessions)
              : Math.max(1, plan.sessionsCount)
            : null,
        startDate: parseStartDate(line.startDate),
      };
      detailRows.push({
        ...accountConnect,
        subscription: { connect: { id: plan.id } },
        itemSku: plan.code,
        itemName: plan.name,
        unitName: plan.unitName,
        quantity: qty,
        unitPrice,
        unitCost: Number(plan.costPrice),
        lineTotal,
        lineNumber: index + 1,
      });
    }
  }

  return { detailRows, subTotal, hasSubscription, subscriptionForCustomer };
}

function isPayOffInvoice(invoice: {
  notes: string | null;
  details: Array<{ itemSku: string }>;
}) {
  return (
    invoice.notes === BALANCE_PAYOFF_NOTES ||
    invoice.details.some((d) => d.itemSku === "PAYOFF")
  );
}

/** Balance = total CREDIT receipts − total PAY_OFF receipts. */
async function getCustomerBalanceAmount(
  tx: Prisma.TransactionClient | typeof prisma,
  accountId: string,
  customerId: string,
) {
  const invoices = await tx.salesInvoice.findMany({
    where: {
      accountId,
      customerId,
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
    if (isPayOffInvoice(invoice)) {
      payoffs += amount;
      continue;
    }
    if (invoice.paymentMethod === "CREDIT") credits += amount;
  }
  return credits - payoffs;
}

async function syncCustomerBalance(
  tx: Prisma.TransactionClient,
  accountId: string,
  customerId: string | null | undefined,
) {
  if (!customerId) return;

  const balance = await getCustomerBalanceAmount(tx, accountId, customerId);
  await tx.customer.update({
    where: { id: customerId },
    data: { balance },
  });
}

async function reverseSaleEffects(
  tx: Prisma.TransactionClient,
  accountId: string,
  invoice: {
    id: string;
    customerId: string | null;
    paymentMethod: PaymentMethod;
    totalAmount: Prisma.Decimal;
    details: Array<{
      itemId: string | null;
      quantity: Prisma.Decimal;
      unitCost: Prisma.Decimal;
    }>;
  },
) {
  for (const detail of invoice.details) {
    if (!detail.itemId) continue;
    const item = await tx.item.findFirst({
      where: { id: detail.itemId, accountId, trackStock: true, isDeleted: false },
    });
    if (!item) continue;
    const qty = Number(detail.quantity);
    await tx.item.update({
      where: { id: item.id },
      data: { stockQuantity: { increment: qty } },
    });
    await tx.inventoryTransaction.create({
      data: {
        accountId,
        itemId: item.id,
        txnType: "RETURN_IN",
        quantity: qty,
        unitCost: Number(detail.unitCost),
        referenceType: "SalesInvoiceEdit",
        referenceId: invoice.id,
      },
    });
  }
}

type SaleEditContext = {
  previousCustomerId: string | null;
  previousSubscriptionIds: string[];
};

async function refreshCustomerCurrentPlan(
  tx: Prisma.TransactionClient,
  accountId: string,
  customerId: string,
) {
  const latest = await tx.customerSubscription.findFirst({
    where: {
      accountId,
      customerId,
      isDeleted: false,
    },
    orderBy: [{ createdAt: "desc" }, { updatedAt: "desc" }],
  });

  await tx.customer.update({
    where: { id: customerId },
    data: latest
      ? {
          currentSubscriptionId: latest.subscriptionId,
          subscriptionName: latest.subscriptionName,
          subscriptionExpiryDate: latest.expiryDate,
          subscriptionExpiryNotifiedAt: null,
          isUnsubscribed: latest.isUnsubscribed,
        }
      : {
          currentSubscriptionId: null,
          subscriptionName: null,
          subscriptionExpiryDate: null,
          subscriptionExpiryNotifiedAt: null,
          isUnsubscribed: true,
        },
  });
  await syncCustomerSessionsLeft(tx, accountId, customerId);
}

async function findCustomerSubscriptionIdByInvoice(
  tx: Prisma.TransactionClient,
  accountId: string,
  salesInvoiceId: string,
) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM "CustomerSubscription"
    WHERE "accountId" = ${accountId}
      AND "salesInvoiceId" = ${salesInvoiceId}
      AND "isDeleted" = false
    LIMIT 1
  `;
  return rows[0]?.id ?? null;
}

async function linkCustomerSubscriptionToInvoice(
  tx: Prisma.TransactionClient,
  subscriptionRowId: string,
  salesInvoiceId: string,
) {
  await tx.$executeRaw`
    UPDATE "CustomerSubscription"
    SET "salesInvoiceId" = ${salesInvoiceId}
    WHERE id = ${subscriptionRowId}
  `;
}

async function softDeleteCustomerSubscriptionsByInvoice(
  tx: Prisma.TransactionClient,
  accountId: string,
  salesInvoiceId: string,
  userId: string,
) {
  const result = await tx.$executeRaw`
    UPDATE "CustomerSubscription"
    SET "isDeleted" = true,
        "updatedBy" = ${userId}
    WHERE "accountId" = ${accountId}
      AND "salesInvoiceId" = ${salesInvoiceId}
      AND "isDeleted" = false
  `;
  return Number(result);
}

async function syncCustomerSubscription(
  tx: Prisma.TransactionClient,
  accountId: string,
  userId: string,
  customerId: string | null,
  subscriptionForCustomer: SubscriptionForCustomer | null,
  editContext: SaleEditContext | null,
  salesInvoiceId?: string | null,
) {
  const previousSubscriptionIds = editContext?.previousSubscriptionIds ?? [];
  const previousCustomerId = editContext?.previousCustomerId ?? null;

  if (customerId && subscriptionForCustomer) {
    const isSessions = subscriptionForCustomer.planType === "SESSIONS";
    const expiry = isSessions
      ? null
      : addDuration(
          subscriptionForCustomer.startDate,
          subscriptionForCustomer.durationDays,
          subscriptionForCustomer.durationUnit,
        );
    const planFields = {
      planType: subscriptionForCustomer.planType,
      totalSessions: subscriptionForCustomer.sessions,
    };

    await tx.customer.update({
      where: { id: customerId },
      data: {
        currentSubscriptionId: subscriptionForCustomer.id,
        subscriptionName: subscriptionForCustomer.name,
        subscriptionExpiryDate: expiry,
        subscriptionExpiryNotifiedAt: null,
        isUnsubscribed: false,
      },
    });

    const linkedId = salesInvoiceId
      ? await findCustomerSubscriptionIdByInvoice(tx, accountId, salesInvoiceId)
      : null;

    const existingRecord = linkedId
      ? await tx.customerSubscription.findFirst({
          where: { id: linkedId, accountId, isDeleted: false },
        })
      : editContext
        ? await tx.customerSubscription.findFirst({
            where: {
              accountId,
              isDeleted: false,
              customerId: {
                in: [...new Set([customerId, previousCustomerId].filter(Boolean))] as string[],
              },
              OR: [
                { subscriptionId: subscriptionForCustomer.id },
                ...(previousSubscriptionIds.length
                  ? [{ subscriptionId: { in: previousSubscriptionIds } }]
                  : []),
              ],
            },
            orderBy: { updatedAt: "desc" },
          })
        : null;

    if (existingRecord) {
      await tx.customerSubscription.update({
        where: { id: existingRecord.id },
        data: {
          customerId,
          subscriptionId: subscriptionForCustomer.id,
          subscriptionName: subscriptionForCustomer.name,
          ...planFields,
          expiryDate: expiry,
          createdAt: subscriptionForCustomer.startDate,
          updatedBy: userId,
          isUnsubscribed: false,
          isDeleted: false,
        },
      });
      if (salesInvoiceId) {
        await linkCustomerSubscriptionToInvoice(tx, existingRecord.id, salesInvoiceId);
      }
      await syncCustomerSessionsLeft(tx, accountId, customerId);
      if (previousCustomerId && previousCustomerId !== customerId) {
        await syncCustomerSessionsLeft(tx, accountId, previousCustomerId);
      }
      return;
    }

    const created = await tx.customerSubscription.create({
      data: {
        accountId,
        customerId,
        subscriptionId: subscriptionForCustomer.id,
        subscriptionName: subscriptionForCustomer.name,
        ...planFields,
        expiryDate: expiry,
        createdBy: userId,
        createdAt: subscriptionForCustomer.startDate,
      },
    });
    if (salesInvoiceId) {
      await linkCustomerSubscriptionToInvoice(tx, created.id, salesInvoiceId);
    }
    await syncCustomerSessionsLeft(tx, accountId, customerId);
    return;
  }

  // Receipt removed subscription (edit/delete): drop linked customer subscription rows.
  if (!editContext || !previousCustomerId) return;
  if (!salesInvoiceId && !previousSubscriptionIds.length) return;

  let removed = 0;
  if (salesInvoiceId) {
    removed += await softDeleteCustomerSubscriptionsByInvoice(
      tx,
      accountId,
      salesInvoiceId,
      userId,
    );
  }

  // Legacy rows (no invoice link yet) matched by plan id for this customer.
  if (removed === 0 && previousSubscriptionIds.length) {
    await tx.customerSubscription.updateMany({
      where: {
        accountId,
        customerId: previousCustomerId,
        subscriptionId: { in: previousSubscriptionIds },
        isDeleted: false,
      },
      data: {
        isDeleted: true,
        updatedBy: userId,
      },
    });
  }

  await refreshCustomerCurrentPlan(tx, accountId, previousCustomerId);
}

async function applySaleEffects(
  tx: Prisma.TransactionClient,
  accountId: string,
  userId: string,
  invoiceId: string,
  customerId: string | null,
  paymentMethod: PaymentMethod,
  subTotal: number,
  lines: SaleLineInput[],
  subscriptionForCustomer: SubscriptionForCustomer | null,
  editContext: SaleEditContext | null = null,
) {
  for (const line of lines) {
    if (line.kind !== "item") continue;
    const item = await tx.item.findFirst({
      where: { id: line.id, accountId, trackStock: true, isDeleted: false },
    });
    if (!item) continue;
    const qty = Number(line.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    await tx.item.update({
      where: { id: item.id },
      data: { stockQuantity: { decrement: qty } },
    });
    await tx.inventoryTransaction.create({
      data: {
        accountId,
        itemId: item.id,
        txnType: "SALE",
        quantity: qty,
        unitCost: Number(item.costPrice),
        referenceType: "SalesInvoice",
        referenceId: invoiceId,
        createdBy: userId,
      },
    });
  }

  await syncCustomerSubscription(
    tx,
    accountId,
    userId,
    customerId,
    subscriptionForCustomer,
    editContext,
    invoiceId,
  );
}

function revalidateSalePaths(customerId: string | null) {
  revalidatePath("/app/home");
  revalidatePath("/app/customers");
  revalidatePath("/app/accounting");
  revalidatePath("/app/items");
  revalidatePath("/app/services");
  revalidatePath("/app/subscriptions", "layout");
  revalidatePath("/app/items", "layout");
  revalidatePath("/app/services", "layout");
  revalidatePath("/app/attendance");
  if (customerId) revalidatePath(`/app/customers/${customerId}`);
}

export async function createSaleAction(input: SaleInput) {
  const session = await auth();
  if (!session?.user?.id || !session.user.accountId) {
    throw new Error("Unauthorized");
  }
  const accountId = session.user.accountId;
  const { customerId, lines, notes, invoiceId } = input;
  const invoiceDate = parseInvoiceDate(input.invoiceDate);

  if (!lines.length) throw new Error("Add at least one line to the cart");

  let paymentMethod = parsePayment(input.paymentMethod);
  if (paymentMethod === PaymentMethod.CREDIT && !customerId) {
    throw new Error("Credit sale requires a customer");
  }
  if (input.paymentMethod === "PAY_OFF" && !customerId) {
    throw new Error("Pay off requires a customer");
  }

  const { detailRows, subTotal, hasSubscription, subscriptionForCustomer } =
    await buildDetailRows(accountId, customerId, lines);

  const paidAmount = paymentMethod === PaymentMethod.CREDIT ? 0 : subTotal;
  let saleNotes =
    input.paymentMethod === "PAY_OFF" ? BALANCE_PAYOFF_NOTES : notes?.trim() || null;

  const canDoCredit = canAccess(session, PERMISSIONS.doDebts);

  if (invoiceId) {
    const existing = await prisma.salesInvoice.findFirst({
      where: { id: invoiceId, accountId, isDeleted: false },
      include: { details: { where: { isDeleted: false } } },
    });
    if (!existing) throw new Error("Receipt not found");
    if (
      paymentMethod === PaymentMethod.CREDIT &&
      existing.paymentMethod !== PaymentMethod.CREDIT &&
      !canDoCredit
    ) {
      throw new Error("You don't have permission to make credit sales");
    }

    // Keep balance pay-off receipts marked as OTHER + pay-off notes.
    if (
      existing.notes === BALANCE_PAYOFF_NOTES ||
      existing.details.some((d) => d.itemSku === "PAYOFF")
    ) {
      paymentMethod = PaymentMethod.OTHER;
      saleNotes = BALANCE_PAYOFF_NOTES;
    }

    const previousSubscriptionIds = existing.details
      .map((d) => d.subscriptionId)
      .filter((id): id is string => Boolean(id));

    await prisma.$transaction(async (tx) => {
      await reverseSaleEffects(tx, accountId, existing);
      await tx.salesDetail.deleteMany({ where: { salesInvoiceId: existing.id } });
      await tx.salesInvoice.update({
        where: { id: existing.id },
        data: {
          customerId: customerId || null,
          invoiceDate,
          subTotal,
          totalAmount: subTotal,
          paidAmount,
          paymentMethod,
          notes: saleNotes,
          isSubscription: hasSubscription,
          updatedBy: session.user.id,
          details: { create: detailRows },
        },
      });
      await applySaleEffects(
        tx,
        accountId,
        session.user.id,
        existing.id,
        customerId,
        paymentMethod,
        subTotal,
        lines,
        subscriptionForCustomer,
        {
          previousCustomerId: existing.customerId,
          previousSubscriptionIds,
        },
      );
      await syncCustomerBalance(tx, accountId, existing.customerId);
      await syncCustomerBalance(tx, accountId, customerId);
    });

    revalidateSalePaths(customerId);
    if (existing.customerId && existing.customerId !== customerId) {
      revalidateSalePaths(existing.customerId);
    }
    return { id: existing.id, invoiceNumber: existing.invoiceNumber };
  }

  if (paymentMethod === PaymentMethod.CREDIT && !canDoCredit) {
    throw new Error("You don't have permission to make credit sales");
  }

  const invoiceNumber = await nextInvoiceNumber(accountId);

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.salesInvoice.create({
      data: {
        accountId,
        invoiceNumber,
        invoiceDate,
        customerId: customerId || null,
        cashierUserId: session.user.id,
        subTotal,
        totalAmount: subTotal,
        paidAmount,
        paymentMethod,
        status: "COMPLETED",
        notes: saleNotes,
        isSubscription: hasSubscription,
        createdBy: session.user.id,
        details: { create: detailRows },
      },
    });

    await applySaleEffects(
      tx,
      accountId,
      session.user.id,
      created.id,
      customerId,
      paymentMethod,
      subTotal,
      lines,
      subscriptionForCustomer,
      null,
    );
    await syncCustomerBalance(tx, accountId, customerId);

    return created;
  });

  revalidateSalePaths(customerId);
  return { id: invoice.id, invoiceNumber: invoice.invoiceNumber };
}

export async function createBalancePayOff(customerId: string, amount: number) {
  const session = await requireSession();
  const accountId = session.user.accountId;
  const payAmount = Number(amount);

  if (!customerId) throw new Error("Customer is required");
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    throw new Error("Enter a valid pay-off amount");
  }

  const customer = await prisma.customer.findFirst({
    where: { id: customerId, accountId, isDeleted: false },
    select: { id: true, name: true, balance: true },
  });
  if (!customer) throw new Error("Customer not found");

  const invoiceNumber = await nextInvoiceNumber(accountId);
  const invoice = await prisma.$transaction(async (tx) => {
    const receiptBalance = await getCustomerBalanceAmount(tx, accountId, customer.id);
    const storedBalance = Number(customer.balance);
    // Prefer receipt-derived balance; fall back to stored balance for legacy rows.
    const balance = receiptBalance > 0 ? receiptBalance : storedBalance;
    if (balance <= 0) throw new Error("Customer has no balance to pay off");
    if (payAmount > balance) {
      throw new Error(`Amount cannot exceed balance (${balance})`);
    }

    const created = await tx.salesInvoice.create({
      data: {
        accountId,
        invoiceNumber,
        invoiceDate: new Date(),
        customerId: customer.id,
        cashierUserId: session.user.id,
        subTotal: payAmount,
        totalAmount: payAmount,
        paidAmount: payAmount,
        // Stored as OTHER; UI shows "Pay Off" via notes + PAYOFF line sku.
        paymentMethod: PaymentMethod.OTHER,
        status: "COMPLETED",
        notes: BALANCE_PAYOFF_NOTES,
        isSubscription: false,
        createdBy: session.user.id,
        details: {
          create: [
            {
              account: { connect: { id: accountId } },
              itemSku: "PAYOFF",
              itemName: "Pay Off",
              unitName: "—",
              quantity: 1,
              unitPrice: payAmount,
              unitCost: 0,
              lineTotal: payAmount,
              lineNumber: 1,
            },
          ],
        },
      },
    });

    await tx.customer.update({
      where: { id: customer.id },
      data: {
        balance: balance - payAmount,
        updatedBy: session.user.id,
      },
    });

    return created;
  });

  revalidateSalePaths(customer.id);
  return { id: invoice.id, invoiceNumber: invoice.invoiceNumber };
}

export async function updateBalancePayOff(invoiceId: string, amount: number) {
  const session = await requireSession();
  const accountId = session.user.accountId;
  const payAmount = Number(amount);
  const id = invoiceId.trim();

  if (!id) throw new Error("Receipt id is required");
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    throw new Error("Enter a valid pay-off amount");
  }

  const existing = await prisma.salesInvoice.findFirst({
    where: { id, accountId, isDeleted: false },
    include: { details: { where: { isDeleted: false } } },
  });
  if (!existing) throw new Error("Receipt not found");
  if (!existing.customerId) throw new Error("Pay-off receipt has no customer");
  if (
    existing.notes !== BALANCE_PAYOFF_NOTES &&
    !existing.details.some((d) => d.itemSku === "PAYOFF")
  ) {
    throw new Error("Not a pay-off receipt");
  }

  await prisma.$transaction(async (tx) => {
    const receiptBalance = await getCustomerBalanceAmount(
      tx,
      accountId,
      existing.customerId!,
    );
    const previousAmount = Number(existing.totalAmount);
    // Editing a pay-off frees its previous amount back into available balance.
    const available = receiptBalance + previousAmount;
    if (payAmount > available) {
      throw new Error(`Amount cannot exceed balance (${available})`);
    }

    await tx.salesDetail.deleteMany({ where: { salesInvoiceId: existing.id } });
    await tx.salesInvoice.update({
      where: { id: existing.id },
      data: {
        subTotal: payAmount,
        totalAmount: payAmount,
        paidAmount: payAmount,
        paymentMethod: PaymentMethod.OTHER,
        notes: BALANCE_PAYOFF_NOTES,
        updatedBy: session.user.id,
        details: {
          create: [
            {
              account: { connect: { id: accountId } },
              itemSku: "PAYOFF",
              itemName: "Pay Off",
              unitName: "—",
              quantity: 1,
              unitPrice: payAmount,
              unitCost: 0,
              lineTotal: payAmount,
              lineNumber: 1,
            },
          ],
        },
      },
    });

    await syncCustomerBalance(tx, accountId, existing.customerId);
  });

  revalidateSalePaths(existing.customerId);
  return { id: existing.id, invoiceNumber: existing.invoiceNumber };
}

export async function deleteSaleAction(invoiceId: string) {
  const session = await auth();
  if (!session?.user?.id || !session.user.accountId) {
    throw new Error("Unauthorized");
  }
  const accountId = session.user.accountId;
  const id = invoiceId.trim();
  if (!id) throw new Error("Receipt id is required");

  const existing = await prisma.salesInvoice.findFirst({
    where: { id, accountId, isDeleted: false },
    include: { details: { where: { isDeleted: false } } },
  });
  if (!existing) throw new Error("Receipt not found");

  const previousSubscriptionIds = existing.details
    .map((d) => d.subscriptionId)
    .filter((subId): subId is string => Boolean(subId));

  await prisma.$transaction(async (tx) => {
    await reverseSaleEffects(tx, accountId, existing);
    await syncCustomerSubscription(
      tx,
      accountId,
      session.user.id,
      null,
      null,
      {
        previousCustomerId: existing.customerId,
        previousSubscriptionIds,
      },
      existing.id,
    );
    await tx.salesDetail.updateMany({
      where: { salesInvoiceId: existing.id, isDeleted: false },
      data: { isDeleted: true },
    });
    await tx.salesInvoice.update({
      where: { id: existing.id },
      data: { isDeleted: true, updatedBy: session.user.id },
    });
    await syncCustomerBalance(tx, accountId, existing.customerId);
  });

  revalidateSalePaths(existing.customerId);
  return { ok: true as const, invoiceNumber: existing.invoiceNumber };
}

export async function deleteSalesAction(invoiceIds: string[]) {
  const ids = [...new Set(invoiceIds.map((id) => id.trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one receipt");

  const deleted: string[] = [];
  for (const id of ids) {
    const result = await deleteSaleAction(id);
    deleted.push(result.invoiceNumber);
  }
  return { ok: true as const, count: deleted.length, invoiceNumbers: deleted };
}

export async function getSaleForEdit(invoiceId: string) {
  const session = await requireSession();
  const invoice = await prisma.salesInvoice.findFirst({
    where: {
      id: invoiceId,
      accountId: session.user.accountId,
      isDeleted: false,
    },
    include: {
      details: { where: { isDeleted: false }, orderBy: { lineNumber: "asc" } },
      customer: { select: { id: true, name: true, code: true } },
    },
  });
  if (!invoice) return null;

  const isPayOff =
    invoice.notes === BALANCE_PAYOFF_NOTES ||
    invoice.details.some((d) => d.itemSku === "PAYOFF");

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: invoice.invoiceDate.toISOString(),
    customerId: invoice.customerId,
    paymentMethod: isPayOff ? "PAY_OFF" : invoice.paymentMethod,
    notes: invoice.notes,
    lines: invoice.details.map((d) => ({
      kind: (d.itemId
        ? "item"
        : d.serviceId
          ? "service"
          : d.subscriptionId
            ? "subscription"
            : "other") as SaleLineInput["kind"],
      id: d.itemId ?? d.serviceId ?? d.subscriptionId ?? d.id,
      name: d.itemName,
      quantity: Math.max(0.01, Number(d.quantity) || 1),
      unitPrice: Number(d.unitPrice),
    })),
  };
}
