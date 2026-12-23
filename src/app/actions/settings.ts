"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { encryptPassword, decryptPassword } from "@/lib/password-vault";
import {
  decryptDatabaseUrl,
  invalidateTenantPrismaCache,
  masterPrisma,
  prisma,
} from "@/lib/prisma";
import { requirePermission, requireSession } from "@/lib/session";
import {
  DEFAULT_SUBSCRIPTION_COLORS,
  PERMISSION_DEFINITIONS,
  PERMISSIONS,
  SETTING_KEYS,
} from "@/lib/permissions";

export async function saveStoreSettings(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.settings);
  const accountId = session.user.accountId;

  const businessName = String(formData.get("businessName") ?? "").trim();

  const pairs: Array<[string, string]> = [
    [SETTING_KEYS.businessName, businessName],
    [SETTING_KEYS.companyName, businessName],
    [SETTING_KEYS.companyAddress, String(formData.get("companyAddress") ?? "")],
    [SETTING_KEYS.companyPhone, String(formData.get("companyPhone") ?? "")],
    [SETTING_KEYS.companyNote, String(formData.get("companyNote") ?? "")],
    [SETTING_KEYS.currencyCode, String(formData.get("currencyCode") ?? "USD").trim()],
    [SETTING_KEYS.otherCurrencyCode, String(formData.get("otherCurrencyCode") ?? "").trim()],
    [SETTING_KEYS.currencyExchangeRate, String(formData.get("currencyExchangeRate") ?? "1").trim()],
    [
      SETTING_KEYS.currencyExchangeOperation,
      formData.get("currencyExchangeOperation") === "divide" ? "divide" : "multiply",
    ],
  ];

  for (const [key, value] of pairs) {
    await prisma.setting.upsert({
      where: { accountId_key: { accountId, key } },
      update: { value, updatedBy: session.user.id },
      create: {
        accountId,
        key,
        value,
        groupName: key.startsWith("Home.") ? "Home" : "Store",
        createdBy: session.user.id,
      },
    });
  }

  await prisma.account.update({
    where: { id: accountId },
    data: {
      name: businessName || undefined,
      companyName: businessName || null,
      address: String(formData.get("companyAddress") ?? "").trim() || null,
      phone: String(formData.get("companyPhone") ?? "").trim() || null,
      updatedBy: session.user.id,
    },
  });

  revalidatePath("/app/settings");
  revalidatePath("/app/home");
  revalidatePath("/app/customers/reports");
  revalidatePath("/app/items/reports");
  revalidatePath("/app/services/reports");
  revalidatePath("/app/subscriptions/reports");
}

function normalizeHexColor(raw: FormDataEntryValue | null, fallback: string) {
  const v = String(raw ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}

export async function saveFeatureSettings(formData: FormData) {
  const session = await requirePermission(PERMISSIONS.settings);
  const accountId = session.user.accountId;

  const nearExpiryDaysNum = Math.min(
    90,
    Math.max(1, Number.parseInt(String(formData.get("nearExpiryDays") ?? "7"), 10) || 7),
  );

  const pairs: Array<[string, string, string]> = [
    [
      SETTING_KEYS.subscriptionColorExpired,
      normalizeHexColor(
        formData.get("subscriptionColorExpired"),
        DEFAULT_SUBSCRIPTION_COLORS.expired,
      ),
      "Features",
    ],
    [
      SETTING_KEYS.subscriptionColorNearExpiry,
      normalizeHexColor(
        formData.get("subscriptionColorNearExpiry"),
        DEFAULT_SUBSCRIPTION_COLORS.nearExpiry,
      ),
      "Features",
    ],
    [
      SETTING_KEYS.subscriptionColorUnsubscribed,
      normalizeHexColor(
        formData.get("subscriptionColorUnsubscribed"),
        DEFAULT_SUBSCRIPTION_COLORS.unsubscribed,
      ),
      "Features",
    ],
    [
      SETTING_KEYS.subscriptionColorSubscribed,
      normalizeHexColor(
        formData.get("subscriptionColorSubscribed"),
        DEFAULT_SUBSCRIPTION_COLORS.subscribed,
      ),
      "Features",
    ],
    [SETTING_KEYS.nearExpiryDays, String(nearExpiryDaysNum), "Features"],
    [
      SETTING_KEYS.homeShowCustomers,
      formData.get("homeShowCustomers") === "on" ? "true" : "false",
      "Home",
    ],
    [
      SETTING_KEYS.homeShowItems,
      formData.get("homeShowItems") === "on" ? "true" : "false",
      "Home",
    ],
    [
      SETTING_KEYS.homeShowServices,
      formData.get("homeShowServices") === "on" ? "true" : "false",
      "Home",
    ],
    [
      SETTING_KEYS.homeShowSubscriptions,
      formData.get("homeShowCustomers") === "on" &&
      formData.get("homeShowSubscriptions") === "on"
        ? "true"
        : "false",
      "Home",
    ],
    [
      SETTING_KEYS.homeDefaultTab,
      String(formData.get("homeDefaultTab") ?? "subscriptions"),
      "Home",
    ],
  ];

  for (const [key, value, groupName] of pairs) {
    await prisma.setting.upsert({
      where: { accountId_key: { accountId, key } },
      update: { value, updatedBy: session.user.id },
      create: {
        accountId,
        key,
        value,
        groupName,
        createdBy: session.user.id,
      },
    });
  }

  revalidatePath("/app", "layout");
  revalidatePath("/app/settings");
  revalidatePath("/app/customers");
  revalidatePath("/app/subscriptions");
  revalidatePath("/app/home");
}

export type UserFormActionResult =
  | { ok: true }
  | { ok: false; error: string; field?: "username" };

function getAllowedPermissionCodes(session: {
  user: { role: string; isPlatform: boolean; permissions: string[] };
}): Set<string> | null {
  const isAdmin =
    session.user.isPlatform ||
    session.user.role === "ADMIN" ||
    session.user.role === "PLATFORM_ADMIN";
  return isAdmin ? null : new Set(session.user.permissions);
}

export async function createAccountUser(
  formData: FormData,
): Promise<UserFormActionResult> {
  const session = await requirePermission(PERMISSIONS.settings);
  const accountId = session.user.accountId;

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const selectedPermissionCodes = Array.from(
    new Set(
      formData
        .getAll("permissions")
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  );

  if (!username || !displayName || password.length < 6) {
    return {
      ok: false,
      error: "Display name, username, and password (6+ characters) are required",
    };
  }

  const existing = await prisma.user.findFirst({
    where: { username, isDeleted: false },
  });
  if (existing) {
    return {
      ok: false,
      error: "Username is already taken",
      field: "username",
    };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const defByCode = new Map<string, (typeof PERMISSION_DEFINITIONS)[number]>(
    PERMISSION_DEFINITIONS.map((d) => [d.code, d]),
  );
  const allowedCodes = getAllowedPermissionCodes(session);

  const validCodes = selectedPermissionCodes.filter(
    (code) => defByCode.has(code) && (allowedCodes === null || allowedCodes.has(code)),
  );

  const permissionRecords = await Promise.all(
    validCodes.map((code) => {
      const def = defByCode.get(code)!;
      return prisma.permission.upsert({
        where: { accountId_code: { accountId, code } },
        update: { isDeleted: false },
        create: {
          accountId,
          code,
          name: def.name,
          module: def.module,
        },
      });
    }),
  );

  await prisma.user.create({
    data: {
      accountId,
      username,
      displayName,
      phone: String(formData.get("phone") ?? "").trim() || null,
      passwordHash,
      passwordEncrypted: encryptPassword(password),
      role: UserRole.CASHIER,
      createdBy: session.user.id,
      permissions:
        permissionRecords.length > 0
          ? {
              create: permissionRecords.map((p) => ({
                accountId,
                permissionId: p.id,
              })),
            }
          : undefined,
    },
  });

  revalidatePath("/app/settings");
  return { ok: true };
}

export async function updateAccountUser(
  formData: FormData,
): Promise<UserFormActionResult> {
  const session = await requirePermission(PERMISSIONS.settings);
  const accountId = session.user.accountId;

  const userId = String(formData.get("userId") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const password = String(formData.get("password") ?? "");
  const selectedPermissionCodes = Array.from(
    new Set(
      formData
        .getAll("permissions")
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  );

  if (!userId || !username || !displayName) {
    return { ok: false, error: "Display name and username are required" };
  }
  if (password && password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters" };
  }

  const target = await prisma.user.findFirst({
    where: { id: userId, accountId, isDeleted: false },
  });
  if (!target) {
    return { ok: false, error: "User not found" };
  }

  const duplicate = await prisma.user.findFirst({
    where: { username, isDeleted: false, id: { not: userId } },
  });
  if (duplicate) {
    return {
      ok: false,
      error: "Username is already taken",
      field: "username",
    };
  }

  const updateData: {
    username: string;
    displayName: string;
    phone: string | null;
    passwordHash?: string;
    passwordEncrypted?: string;
    updatedBy: string;
  } = {
    username,
    displayName,
    phone,
    updatedBy: session.user.id,
  };

  if (password) {
    updateData.passwordHash = await bcrypt.hash(password, 12);
    updateData.passwordEncrypted = encryptPassword(password);
  }

  const isEditingSelf = userId === session.user.id;

  if (isEditingSelf) {
    await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });
  } else {
    const defByCode = new Map<string, (typeof PERMISSION_DEFINITIONS)[number]>(
      PERMISSION_DEFINITIONS.map((d) => [d.code, d]),
    );
    const allowedCodes = getAllowedPermissionCodes(session);
    const validCodes = selectedPermissionCodes.filter(
      (code) => defByCode.has(code) && (allowedCodes === null || allowedCodes.has(code)),
    );

    const permissionRecords = await Promise.all(
      validCodes.map((code) => {
        const def = defByCode.get(code)!;
        return prisma.permission.upsert({
          where: { accountId_code: { accountId, code } },
          update: { isDeleted: false },
          create: {
            accountId,
            code,
            name: def.name,
            module: def.module,
          },
        });
      }),
    );

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: updateData,
      }),
      prisma.userPermission.deleteMany({
        where: { userId, accountId },
      }),
      ...(permissionRecords.length > 0
        ? [
            prisma.userPermission.createMany({
              data: permissionRecords.map((p) => ({
                accountId,
                userId,
                permissionId: p.id,
              })),
            }),
          ]
        : []),
    ]);
  }

  revalidatePath("/app/settings");
  return { ok: true };
}

export async function deleteAccountUser(userId: string) {
  const session = await requirePermission(PERMISSIONS.settings);
  if (userId === session.user.id) {
    throw new Error("Cannot delete yourself");
  }

  await prisma.user.updateMany({
    where: { id: userId, accountId: session.user.accountId, isDeleted: false },
    data: { isDeleted: true, isActive: false, updatedBy: session.user.id },
  });

  revalidatePath("/app/settings");
}

export async function toggleUserActive(userId: string, isActive: boolean) {
  const session = await requirePermission(PERMISSIONS.settings);
  if (userId === session.user.id) throw new Error("Cannot deactivate yourself");

  await prisma.user.updateMany({
    where: { id: userId, accountId: session.user.accountId },
    data: { isActive, updatedBy: session.user.id },
  });

  revalidatePath("/app/settings");
}

function parseExpiryDate(raw: FormDataEntryValue | null): Date | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const d = new Date(`${s}T23:59:59.999Z`);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid expiry date");
  }
  return d;
}

function parseDatabaseUrl(raw: FormDataEntryValue | null): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (!s.startsWith("postgresql://") && !s.startsWith("postgres://")) {
    throw new Error("Database connection string must start with postgresql:// or postgres://");
  }
  return s;
}

export async function createTenantAccount(formData: FormData) {
  const session = await requireSession();
  if (!session.user.isPlatform) throw new Error("Platform access required");

  const slug = String(formData.get("slug") ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-");
  const name = String(formData.get("name") ?? "").trim();
  const contactPerson = String(formData.get("companyName") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const password = String(formData.get("password") ?? formData.get("adminPassword") ?? "");
  const expiresAt = parseExpiryDate(formData.get("expiresAt"));
  const databaseUrl = parseDatabaseUrl(formData.get("databaseUrl"));

  if (!slug || !name || password.length < 6) {
    throw new Error("Username, sport club name, and password (6+ chars) are required");
  }

  const existingAccount = await masterPrisma.account.findFirst({
    where: { slug, isDeleted: false },
  });
  if (existingAccount) {
    throw new Error("Account username is already taken");
  }

  const existingUser = await masterPrisma.user.findFirst({
    where: { username: slug, isDeleted: false },
  });
  if (existingUser) {
    throw new Error("Username is already taken");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await masterPrisma.account.create({
    data: {
      slug,
      name,
      companyName: contactPerson,
      phone,
      address,
      notes,
      expiresAt,
      databaseUrl: databaseUrl ? encryptPassword(databaseUrl) : null,
      isPlatform: false,
      isActive: true,
      businessType: "SportsClub",
      createdBy: session.user.id,
      users: {
        create: {
          username: slug,
          displayName: contactPerson || name,
          passwordHash,
          passwordEncrypted: encryptPassword(password),
          role: UserRole.ADMIN,
          createdBy: session.user.id,
        },
      },
      currencies: {
        create: [
          {
            code: "USD",
            name: "US Dollar",
            symbol: "$",
            exchangeRate: 1,
            isBase: true,
          },
        ],
      },
      settings: {
        create: [
          { key: SETTING_KEYS.businessName, value: name, groupName: "Store" },
          { key: SETTING_KEYS.companyName, value: name, groupName: "Store" },
          { key: SETTING_KEYS.currencyCode, value: "USD", groupName: "Store" },
          { key: SETTING_KEYS.taxMode, value: "Disabled", groupName: "Store" },
          { key: SETTING_KEYS.priceDecimalDigits, value: "2", groupName: "Store" },
          { key: SETTING_KEYS.homeShowCustomers, value: "true", groupName: "Home" },
          { key: SETTING_KEYS.homeShowItems, value: "true", groupName: "Home" },
          { key: SETTING_KEYS.homeShowServices, value: "true", groupName: "Home" },
          { key: SETTING_KEYS.homeShowSubscriptions, value: "true", groupName: "Home" },
        ],
      },
    },
  });

  revalidatePath("/platform/accounts");
}

export async function updateTenantAccount(formData: FormData) {
  const session = await requireSession();
  if (!session.user.isPlatform) throw new Error("Platform access required");

  const id = String(formData.get("id") ?? "").trim();
  const slug = String(formData.get("slug") ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-");
  const name = String(formData.get("name") ?? "").trim();
  const contactPerson = String(formData.get("companyName") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const password = String(formData.get("password") ?? "");
  const expiresAt = parseExpiryDate(formData.get("expiresAt"));
  const clearDatabaseUrl = formData.get("clearDatabaseUrl") === "on";
  const databaseUrl = clearDatabaseUrl ? null : parseDatabaseUrl(formData.get("databaseUrl"));
  const isActive = formData.get("isActive") === "on";

  if (!id || !slug || !name) {
    throw new Error("Username and sport club name are required");
  }
  if (password && password.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }

  const existing = await masterPrisma.account.findFirst({
    where: { id, isDeleted: false },
  });
  if (!existing) throw new Error("Account not found");

  const conflict = await masterPrisma.account.findFirst({
    where: { slug, isDeleted: false, id: { not: id } },
    select: { id: true },
  });
  if (conflict) {
    throw new Error("Account username is already taken");
  }

  const primaryUser = await masterPrisma.user.findFirst({
    where: {
      accountId: id,
      isDeleted: false,
      role: { in: [UserRole.ADMIN, UserRole.PLATFORM_ADMIN] },
    },
    orderBy: { createdAt: "asc" },
  });

  if (primaryUser && slug !== primaryUser.username) {
    const userConflict = await masterPrisma.user.findFirst({
      where: { username: slug, isDeleted: false, id: { not: primaryUser.id } },
      select: { id: true },
    });
    if (userConflict) {
      throw new Error("Username is already taken by another user");
    }
  }

  const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;
  const passwordEncrypted = password ? encryptPassword(password) : undefined;

  await masterPrisma.$transaction(async (tx) => {
    await tx.account.update({
      where: { id },
      data: {
        slug,
        name,
        companyName: contactPerson,
        phone,
        address,
        notes,
        expiresAt,
        ...(clearDatabaseUrl
          ? { databaseUrl: null }
          : databaseUrl
            ? { databaseUrl: encryptPassword(databaseUrl) }
            : {}),
        isActive: existing.isPlatform ? true : isActive,
        updatedBy: session.user.id,
      },
    });

    if (primaryUser) {
      await tx.user.update({
        where: { id: primaryUser.id },
        data: {
          username: slug,
          ...(passwordHash ? { passwordHash, passwordEncrypted } : {}),
          updatedBy: session.user.id,
        },
      });
    }
  });

  invalidateTenantPrismaCache(id);
  revalidatePath("/platform/accounts");
}

export async function revealAccountDatabaseUrl(
  accountId: string,
): Promise<{ databaseUrl: string | null }> {
  const session = await requireSession();
  if (!session.user.isPlatform) throw new Error("Platform access required");

  const account = await masterPrisma.account.findFirst({
    where: { id: accountId, isDeleted: false },
    select: { databaseUrl: true },
  });

  return { databaseUrl: decryptDatabaseUrl(account?.databaseUrl) };
}

export async function revealAccountPassword(accountId: string): Promise<{ password: string | null }> {
  const session = await requireSession();
  if (!session.user.isPlatform) throw new Error("Platform access required");

  const primaryUser = await prisma.user.findFirst({
    where: {
      accountId,
      isDeleted: false,
      role: { in: [UserRole.ADMIN, UserRole.PLATFORM_ADMIN] },
    },
    orderBy: { createdAt: "asc" },
    select: { passwordEncrypted: true },
  });

  return { password: decryptPassword(primaryUser?.passwordEncrypted) };
}

export async function revealUserPassword(userId: string): Promise<{ password: string | null }> {
  const session = await requireSession();
  if (!session.user.isPlatform) throw new Error("Platform access required");

  const user = await prisma.user.findFirst({
    where: { id: userId, isDeleted: false },
    select: { passwordEncrypted: true },
  });

  return { password: decryptPassword(user?.passwordEncrypted) };
}
