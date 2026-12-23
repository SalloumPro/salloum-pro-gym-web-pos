import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PERMISSION_DEFINITIONS, SETTING_KEYS } from "../src/lib/permissions";

const prisma = new PrismaClient();

async function seedPermissions(accountId: string) {
  for (const def of PERMISSION_DEFINITIONS) {
    const existing = await prisma.permission.findFirst({
      where: { accountId, code: def.code },
    });
    if (existing) {
      await prisma.permission.update({
        where: { id: existing.id },
        data: { name: def.name, module: def.module },
      });
    } else {
      await prisma.permission.create({
        data: {
          accountId,
          code: def.code,
          name: def.name,
          module: def.module,
        },
      });
    }
  }
}

async function seedAccountDefaults(accountId: string, businessName: string) {
  const defaults: Array<{ key: string; value: string; groupName: string }> = [
    { key: SETTING_KEYS.businessName, value: businessName, groupName: "Store" },
    { key: SETTING_KEYS.companyName, value: businessName, groupName: "Store" },
    { key: SETTING_KEYS.cultureName, value: "en-US", groupName: "Store" },
    { key: SETTING_KEYS.taxMode, value: "Disabled", groupName: "Store" },
    { key: SETTING_KEYS.taxDefaultRate, value: "0", groupName: "Store" },
    { key: SETTING_KEYS.priceDecimalDigits, value: "2", groupName: "Store" },
    { key: SETTING_KEYS.currencyCode, value: "USD", groupName: "Store" },
    { key: SETTING_KEYS.otherCurrencyCode, value: "LBP", groupName: "Store" },
    { key: SETTING_KEYS.currencyExchangeRate, value: "89500", groupName: "Store" },
    { key: SETTING_KEYS.currencyExchangeOperation, value: "Multiply", groupName: "Store" },
    { key: SETTING_KEYS.receiptPrintAutomation, value: "AskBeforePrinting", groupName: "Store" },
    { key: SETTING_KEYS.homeShowCustomers, value: "true", groupName: "Home" },
    { key: SETTING_KEYS.homeShowItems, value: "true", groupName: "Home" },
    { key: SETTING_KEYS.homeShowServices, value: "true", groupName: "Home" },
    { key: SETTING_KEYS.homeShowSubscriptions, value: "true", groupName: "Home" },
    { key: SETTING_KEYS.homeDefaultTab, value: "Parties", groupName: "Home" },
  ];

  for (const s of defaults) {
    await prisma.setting.upsert({
      where: { accountId_key: { accountId, key: s.key } },
      update: { value: s.value },
      create: { accountId, key: s.key, value: s.value, groupName: s.groupName },
    });
  }

  await prisma.currency.upsert({
    where: { accountId_code: { accountId, code: "USD" } },
    update: {},
    create: {
      accountId,
      code: "USD",
      name: "US Dollar",
      symbol: "$",
      exchangeRate: 1,
      decimalPlaces: 2,
      isBase: true,
    },
  });

  await prisma.currency.upsert({
    where: { accountId_code: { accountId, code: "LBP" } },
    update: {},
    create: {
      accountId,
      code: "LBP",
      name: "Lebanese Pound",
      symbol: "L£",
      exchangeRate: 89500,
      decimalPlaces: 0,
      isBase: false,
    },
  });

  await seedPermissions(accountId);
}

async function main() {
  const passwordHash = await bcrypt.hash("Admin@123", 12);

  const platform = await prisma.account.upsert({
    where: { slug: "salloum" },
    update: {
      name: "Salloum",
      companyName: "Salloum Pro Gym",
      isPlatform: true,
      isActive: true,
      businessType: "SportsClub",
    },
    create: {
      slug: "salloum",
      name: "Salloum",
      companyName: "Salloum Pro Gym",
      isPlatform: true,
      isActive: true,
      businessType: "SportsClub",
      email: "admin@salloum.local",
    },
  });

  await seedAccountDefaults(platform.id, "Salloum Pro Gym");

  await prisma.user.upsert({
    where: { username: "admin" },
    update: {
      accountId: platform.id,
      displayName: "Platform Admin",
      passwordHash,
      role: UserRole.PLATFORM_ADMIN,
      isActive: true,
      isDeleted: false,
    },
    create: {
      accountId: platform.id,
      username: "admin",
      displayName: "Platform Admin",
      email: "admin@salloum.local",
      passwordHash,
      role: UserRole.PLATFORM_ADMIN,
      isActive: true,
    },
  });

  const demo = await prisma.account.upsert({
    where: { slug: "demo-gym" },
    update: {
      name: "Demo Gym",
      companyName: "Demo Gym Branch",
      isPlatform: false,
      isActive: true,
    },
    create: {
      slug: "demo-gym",
      name: "Demo Gym",
      companyName: "Demo Gym Branch",
      isPlatform: false,
      isActive: true,
      businessType: "SportsClub",
    },
  });

  await seedAccountDefaults(demo.id, "Demo Gym");

  await prisma.user.upsert({
    where: { username: "demoadmin" },
    update: {
      accountId: demo.id,
      displayName: "Demo Admin",
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
      isDeleted: false,
    },
    create: {
      accountId: demo.id,
      username: "demoadmin",
      displayName: "Demo Admin",
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  const monthly = await prisma.subscription.upsert({
    where: { accountId_code: { accountId: demo.id, code: "SUB-MONTHLY" } },
    update: {},
    create: {
      accountId: demo.id,
      code: "SUB-MONTHLY",
      name: "Monthly Membership",
      description: "30-day gym access",
      durationDays: 30,
      durationUnit: "DAY",
      salePrice: 50,
      costPrice: 0,
    },
  });

  await prisma.subscription.upsert({
    where: { accountId_code: { accountId: demo.id, code: "SUB-YEARLY" } },
    update: {},
    create: {
      accountId: demo.id,
      code: "SUB-YEARLY",
      name: "Yearly Membership",
      description: "365-day gym access",
      durationDays: 365,
      durationUnit: "DAY",
      salePrice: 450,
      costPrice: 0,
    },
  });

  await prisma.service.upsert({
    where: { accountId_code: { accountId: demo.id, code: "SVC-PT" } },
    update: {},
    create: {
      accountId: demo.id,
      code: "SVC-PT",
      name: "Personal Training Session",
      salePrice: 30,
      unitName: "SVC",
    },
  });

  await prisma.item.upsert({
    where: { accountId_sku: { accountId: demo.id, sku: "ITM-WATER" } },
    update: {},
    create: {
      accountId: demo.id,
      sku: "ITM-WATER",
      barcode: "10001",
      name: "Bottled Water",
      unitName: "Pcs",
      salePrice: 1.5,
      costPrice: 0.5,
      stockQuantity: 100,
      trackStock: true,
    },
  });

  await prisma.customer.upsert({
    where: { accountId_code: { accountId: demo.id, code: "CUS-0001" } },
    update: {},
    create: {
      accountId: demo.id,
      code: "CUS-0001",
      name: "John Athlete",
      phone: "+96170000001",
      currentSubscriptionId: monthly.id,
      subscriptionName: monthly.name,
      subscriptionExpiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  console.log("Seed complete.");
  console.log("Platform login → user: admin / pass: Admin@123");
  console.log("Demo gym login → user: demoadmin / pass: Admin@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
