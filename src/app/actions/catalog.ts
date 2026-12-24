"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SubscriptionDurationUnit } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  nextCategoryCode,
  nextItemSku,
  nextServiceCode,
  nextSubscriptionCode,
  parseBarcodes,
} from "@/lib/codes";

function parseDurationUnit(raw: string) {
  return (Object.values(SubscriptionDurationUnit) as string[]).includes(raw)
    ? (raw as SubscriptionDurationUnit)
    : SubscriptionDurationUnit.DAY;
}

/** Find an existing category by name, or create one. Empty name clears the category. */
async function resolveCategoryId(
  accountId: string,
  userId: string,
  rawName: string,
): Promise<string | null> {
  const name = rawName.trim();
  if (!name) return null;

  const existing = await prisma.category.findFirst({
    where: {
      accountId,
      isDeleted: false,
      name: { equals: name, mode: "insensitive" },
    },
  });
  if (existing) return existing.id;

  const code = await nextCategoryCode(accountId);
  const created = await prisma.category.create({
    data: {
      accountId,
      code,
      name,
      description: name,
      createdBy: userId,
    },
  });
  return created.id;
}

export async function createItem(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.addItem);
  const accountId = session.user.accountId;
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Description is required");

  const sku = await nextItemSku(accountId);
  const barcodes = parseBarcodes(String(formData.get("barcodes") ?? ""));
  const primary = barcodes[0] ?? null;
  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  const item = await prisma.item.create({
    data: {
      accountId,
      sku,
      name,
      barcode: primary,
      categoryId,
      unitName: String(formData.get("unitName") ?? "Pcs").trim() || "Pcs",
      salePrice: Number(formData.get("salePrice") ?? 0),
      trackStock: true,
      createdBy: session.user.id,
    },
  });

  if (barcodes.length) {
    await prisma.itemBarcode.createMany({
      data: barcodes.map((barcode, i) => ({
        accountId,
        itemId: item.id,
        barcode,
        isPrimary: i === 0,
      })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/app/items");
  revalidatePath("/app/items/reports");
  revalidatePath("/app/home");
}

export async function updateItem(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.itemsData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) throw new Error("Invalid item");

  const barcodes = parseBarcodes(String(formData.get("barcodes") ?? ""));
  const primary = barcodes[0] ?? null;
  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  await prisma.item.updateMany({
    where: { id, accountId, isDeleted: false },
    data: {
      name,
      barcode: primary,
      categoryId,
      unitName: String(formData.get("unitName") ?? "Pcs").trim() || "Pcs",
      salePrice: Number(formData.get("salePrice") ?? 0),
      isActive: formData.get("isActive") === "on",
      updatedBy: session.user.id,
    },
  });

  await prisma.itemBarcode.deleteMany({ where: { itemId: id, accountId } });
  if (barcodes.length) {
    await prisma.itemBarcode.createMany({
      data: barcodes.map((barcode, i) => ({
        accountId,
        itemId: id,
        barcode,
        isPrimary: i === 0,
      })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/app/items");
  revalidatePath(`/app/items/${id}`);
  revalidatePath("/app/items/reports");
}

export async function createService(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.addService);
  const accountId = session.user.accountId;
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Description is required");

  const code = await nextServiceCode(accountId);
  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  await prisma.service.create({
    data: {
      accountId,
      code,
      name,
      categoryId,
      salePrice: Number(formData.get("salePrice") ?? 0),
      costPrice: Number(formData.get("costPrice") ?? 0),
      unitName: "SVC",
      createdBy: session.user.id,
    },
  });

  revalidatePath("/app/services");
  revalidatePath("/app/services/reports");
  revalidatePath("/app/home");
}

export async function updateService(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.servicesData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) throw new Error("Invalid service");

  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  await prisma.service.updateMany({
    where: { id, accountId, isDeleted: false },
    data: {
      name,
      categoryId,
      salePrice: Number(formData.get("salePrice") ?? 0),
      costPrice: Number(formData.get("costPrice") ?? 0),
      isActive: formData.get("isActive") === "on",
      updatedBy: session.user.id,
    },
  });

  revalidatePath("/app/services");
  revalidatePath(`/app/services/${id}`);
  revalidatePath("/app/services/reports");
}

function parsePlanTerms(formData: FormData) {
  const planType = formData.get("planType") === "SESSIONS" ? "SESSIONS" : "DURATION";
  const durationDays = Number(formData.get("durationDays") ?? 30);
  if (planType === "SESSIONS") {
    const sessionsCount = Number(formData.get("sessionsCount") ?? 0);
    if (!Number.isInteger(sessionsCount) || sessionsCount <= 0) {
      throw new Error("Sessions must be a whole number greater than zero");
    }
    return { planType, sessionsCount, durationDays: Number.isFinite(durationDays) ? durationDays : 30 } as const;
  }
  if (!Number.isFinite(durationDays) || durationDays <= 0) {
    throw new Error("Duration must be greater than zero");
  }
  return { planType, sessionsCount: 0, durationDays: Math.floor(durationDays) } as const;
}

export async function createSubscription(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.addSubscription);
  const accountId = session.user.accountId;
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Description is required");

  const code = await nextSubscriptionCode(accountId);
  const durationUnit = parseDurationUnit(String(formData.get("durationUnit") ?? "DAY"));
  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  await prisma.subscription.create({
    data: {
      accountId,
      code,
      name,
      description: name,
      categoryId,
      ...parsePlanTerms(formData),
      durationUnit,
      salePrice: Number(formData.get("salePrice") ?? 0),
      createdBy: session.user.id,
    },
  });

  revalidatePath("/app/subscriptions");
  revalidatePath("/app/subscriptions/reports");
  revalidatePath("/app/home");
}

export async function updateSubscription(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.subscriptionsData);
  const accountId = session.user.accountId;
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) throw new Error("Invalid subscription");

  const durationUnit = parseDurationUnit(String(formData.get("durationUnit") ?? "DAY"));
  const categoryId = await resolveCategoryId(
    accountId,
    session.user.id,
    String(formData.get("category") ?? ""),
  );

  await prisma.subscription.updateMany({
    where: { id, accountId, isDeleted: false },
    data: {
      name,
      description: name,
      categoryId,
      ...parsePlanTerms(formData),
      durationUnit,
      salePrice: Number(formData.get("salePrice") ?? 0),
      isActive: formData.get("isActive") === "on",
      updatedBy: session.user.id,
    },
  });

  revalidatePath("/app/subscriptions");
  revalidatePath(`/app/subscriptions/${id}`);
  revalidatePath("/app/subscriptions/reports");
}

export async function softDeleteItem(id: string) {
  const session = await requirePermission(PERMISSIONS.itemsData);
  const accountId = session.user.accountId;

  const item = await prisma.item.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!item) throw new Error("Item not found");

  const [salesCount, purchaseCount] = await Promise.all([
    prisma.salesDetail.count({
      where: {
        itemId: id,
        accountId,
        isDeleted: false,
        salesInvoice: { isDeleted: false },
      },
    }),
    prisma.purchaseDetail.count({
      where: {
        itemId: id,
        accountId,
        isDeleted: false,
        purchaseInvoice: { isDeleted: false },
      },
    }),
  ]);
  if (salesCount > 0 || purchaseCount > 0) {
    throw new Error("Cannot delete an item that has related receipts");
  }

  await prisma.item.updateMany({
    where: { id, accountId },
    data: { isDeleted: true, isActive: false, updatedBy: session.user.id },
  });
  revalidatePath("/app/items");
  revalidatePath(`/app/items/${id}`);
  revalidatePath("/app/items/reports");
  redirect("/app/items");
}

export async function softDeleteService(id: string) {
  const session = await requirePermission(PERMISSIONS.servicesData);
  const accountId = session.user.accountId;

  const service = await prisma.service.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!service) throw new Error("Service not found");

  const receiptCount = await prisma.salesDetail.count({
    where: {
      serviceId: id,
      accountId,
      isDeleted: false,
      salesInvoice: { isDeleted: false },
    },
  });
  if (receiptCount > 0) {
    throw new Error("Cannot delete a service that has related receipts");
  }

  await prisma.service.updateMany({
    where: { id, accountId },
    data: { isDeleted: true, isActive: false, updatedBy: session.user.id },
  });
  revalidatePath("/app/services");
  revalidatePath(`/app/services/${id}`);
  revalidatePath("/app/services/reports");
  redirect("/app/services");
}

export async function softDeleteSubscription(id: string) {
  const session = await requirePermission(PERMISSIONS.subscriptionsData);
  const accountId = session.user.accountId;

  const plan = await prisma.subscription.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!plan) throw new Error("Subscription plan not found");

  const receiptCount = await prisma.salesDetail.count({
    where: {
      subscriptionId: id,
      accountId,
      isDeleted: false,
      salesInvoice: { isDeleted: false },
    },
  });
  if (receiptCount > 0) {
    throw new Error("Cannot delete a subscription plan that has related receipts");
  }

  await prisma.subscription.updateMany({
    where: { id, accountId },
    data: { isDeleted: true, isActive: false, updatedBy: session.user.id },
  });
  revalidatePath("/app/subscriptions");
  revalidatePath(`/app/subscriptions/${id}`);
  revalidatePath("/app/subscriptions/reports");
  redirect("/app/subscriptions");
}
