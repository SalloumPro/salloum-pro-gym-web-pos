import { prisma } from "@/lib/prisma";
import { DEFAULT_SUBSCRIPTION_COLORS, SETTING_KEYS } from "@/lib/permissions";

export type AccountFeatures = {
  subscriptionColorExpired: string;
  subscriptionColorNearExpiry: string;
  subscriptionColorUnsubscribed: string;
  subscriptionColorSubscribed: string;
  nearExpiryDays: number;
  homeShowCustomers: boolean;
  homeShowSubscriptions: boolean;
  homeShowItems: boolean;
  homeShowServices: boolean;
  homeDefaultTab: string;
  currencyCode: string;
  otherCurrencyCode: string;
  currencyExchangeRate: number;
  currencyExchangeOperation: "multiply" | "divide";
};

const FEATURE_KEYS = [
  SETTING_KEYS.subscriptionColorExpired,
  SETTING_KEYS.subscriptionColorNearExpiry,
  SETTING_KEYS.subscriptionColorUnsubscribed,
  SETTING_KEYS.subscriptionColorSubscribed,
  SETTING_KEYS.nearExpiryDays,
  SETTING_KEYS.homeShowCustomers,
  SETTING_KEYS.homeShowSubscriptions,
  SETTING_KEYS.homeShowItems,
  SETTING_KEYS.homeShowServices,
  SETTING_KEYS.homeDefaultTab,
  SETTING_KEYS.currencyCode,
  SETTING_KEYS.otherCurrencyCode,
  SETTING_KEYS.currencyExchangeRate,
  SETTING_KEYS.currencyExchangeOperation,
] as const;

export async function getAccountFeatures(accountId: string): Promise<AccountFeatures> {
  const rows = await prisma.setting.findMany({
    where: {
      accountId,
      isDeleted: false,
      key: { in: [...FEATURE_KEYS] },
    },
  });

  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const parsedDays = Number.parseInt(map[SETTING_KEYS.nearExpiryDays] ?? "7", 10);
  const nearExpiryDays =
    Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 90 ? parsedDays : 7;

  const parsedRate = Number.parseFloat(map[SETTING_KEYS.currencyExchangeRate] ?? "1");
  const currencyExchangeRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 1;
  const currencyExchangeOperation =
    map[SETTING_KEYS.currencyExchangeOperation] === "divide" ? "divide" : "multiply";

  return {
    subscriptionColorExpired:
      map[SETTING_KEYS.subscriptionColorExpired] || DEFAULT_SUBSCRIPTION_COLORS.expired,
    subscriptionColorNearExpiry:
      map[SETTING_KEYS.subscriptionColorNearExpiry] || DEFAULT_SUBSCRIPTION_COLORS.nearExpiry,
    subscriptionColorUnsubscribed:
      map[SETTING_KEYS.subscriptionColorUnsubscribed] || DEFAULT_SUBSCRIPTION_COLORS.unsubscribed,
    subscriptionColorSubscribed:
      map[SETTING_KEYS.subscriptionColorSubscribed] || DEFAULT_SUBSCRIPTION_COLORS.subscribed,
    nearExpiryDays,
    homeShowCustomers: (map[SETTING_KEYS.homeShowCustomers] ?? "true") === "true",
    homeShowSubscriptions: (map[SETTING_KEYS.homeShowSubscriptions] ?? "true") === "true",
    homeShowItems: (map[SETTING_KEYS.homeShowItems] ?? "true") === "true",
    homeShowServices: (map[SETTING_KEYS.homeShowServices] ?? "true") === "true",
    homeDefaultTab: map[SETTING_KEYS.homeDefaultTab] || "subscriptions",
    currencyCode: (map[SETTING_KEYS.currencyCode] ?? "USD").trim() || "USD",
    otherCurrencyCode: (map[SETTING_KEYS.otherCurrencyCode] ?? "").trim(),
    currencyExchangeRate,
    currencyExchangeOperation,
  };
}
