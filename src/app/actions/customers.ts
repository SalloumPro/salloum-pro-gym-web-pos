"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CustomerGender } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { ageFromDob, parseAgeInput } from "@/lib/age";

function parseGender(raw: string) {
  return (Object.values(CustomerGender) as string[]).includes(raw)
    ? (raw as CustomerGender)
    : CustomerGender.UNSPECIFIED;
}

function parseDob(raw: string) {
  if (!raw.trim()) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function resolveAge(dateOfBirth: Date | null, ageRaw: string | number | null | undefined) {
  if (dateOfBirth) return ageFromDob(dateOfBirth);
  return parseAgeInput(ageRaw);
}

async function assertUniqueCustomerName(
  accountId: string,
  name: string,
  excludeId?: string,
) {
  const existing = await prisma.customer.findFirst({
    where: {
      accountId,
      isDeleted: false,
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new Error("Customer name already exists");
}

export async function createCustomer(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.addCustomer);
  const accountId = session.user.accountId;

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const gender = parseGender(String(formData.get("gender") ?? "UNSPECIFIED"));
  const dateOfBirth = parseDob(String(formData.get("dateOfBirth") ?? ""));
  const age = resolveAge(dateOfBirth, String(formData.get("age") ?? ""));

  if (!name) throw new Error("Name is required");
  await assertUniqueCustomerName(accountId, name);

  const count = await prisma.customer.count({ where: { accountId } });
  const code = `CUS-${String(count + 1).padStart(4, "0")}`;

  await prisma.customer.create({
    data: {
      accountId,
      code,
      name,
      phone,
      address,
      notes,
      gender,
      dateOfBirth,
      age,
      createdBy: session.user.id,
    },
  });

  revalidatePath("/app/customers");
  revalidatePath("/app/customers/reports");
  revalidatePath("/app/home");
}

export async function createCustomerQuick(input: {
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
  gender?: string;
  dateOfBirth?: string;
  age?: string | number | null;
}) {
  try {
    const session = await requirePermission(PERMISSIONS.addCustomer);
    const accountId = session.user.accountId;
    const name = input.name.trim();
    const phone = input.phone?.trim() || null;
    const address = input.address?.trim() || null;
    const notes = input.notes?.trim() || null;
    const gender = parseGender(input.gender ?? "UNSPECIFIED");
    const dateOfBirth = parseDob(input.dateOfBirth ?? "");
    const age = resolveAge(dateOfBirth, input.age);

    if (!name) return { ok: false as const, error: "Full name is required" };
    try {
      await assertUniqueCustomerName(accountId, name);
    } catch (e) {
      return {
        ok: false as const,
        error: e instanceof Error ? e.message : "Customer name already exists",
      };
    }

    const count = await prisma.customer.count({ where: { accountId } });
    const code = `CUS-${String(count + 1).padStart(4, "0")}`;

    const created = await prisma.customer.create({
      data: {
        accountId,
        code,
        name,
        phone,
        address,
        notes,
        gender,
        dateOfBirth,
        age,
        createdBy: session.user.id,
      },
    });

    revalidatePath("/app/customers");
    revalidatePath("/app/customers/reports");
    revalidatePath("/app/home");
    return {
      ok: true as const,
      id: created.id,
      code: created.code,
      name: created.name,
    };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Could not add customer",
    };
  }
}

export async function updateCustomer(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) throw new Error("Invalid customer");
  await assertUniqueCustomerName(session.user.accountId, name, id);

  const dateOfBirth = parseDob(String(formData.get("dateOfBirth") ?? ""));
  const age = resolveAge(dateOfBirth, String(formData.get("age") ?? ""));

  await prisma.customer.updateMany({
    where: { id, accountId: session.user.accountId, isDeleted: false },
    data: {
      name,
      phone: String(formData.get("phone") ?? "").trim() || null,
      address: String(formData.get("address") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      gender: parseGender(String(formData.get("gender") ?? "UNSPECIFIED")),
      dateOfBirth,
      age,
      isActive: formData.get("isActive") === "on",
      updatedBy: session.user.id,
    },
  });

  revalidatePath("/app/customers");
  revalidatePath("/app/customers/reports");
  revalidatePath(`/app/customers/${id}`);
}

export async function softDeleteCustomer(id: string) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const accountId = session.user.accountId;

  const customer = await prisma.customer.findFirst({
    where: { id, accountId, isDeleted: false },
    select: { id: true },
  });
  if (!customer) throw new Error("Customer not found");

  const receiptCount = await prisma.salesInvoice.count({
    where: { customerId: id, accountId, isDeleted: false },
  });
  if (receiptCount > 0) {
    throw new Error("Cannot delete a customer that has related receipts");
  }

  await prisma.customer.updateMany({
    where: { id, accountId },
    data: { isDeleted: true, isActive: false, updatedBy: session.user.id },
  });
  revalidatePath("/app/customers");
  revalidatePath("/app/customers/reports");
  redirect("/app/customers");
}
