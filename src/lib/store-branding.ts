import { prisma } from "@/lib/prisma";
import { SETTING_KEYS } from "@/lib/permissions";

export type StoreReportBranding = {
  businessName: string;
  phone: string;
  address: string;
  receiptNote: string;
};

export async function getStoreReportBranding(
  accountId: string,
): Promise<StoreReportBranding> {
  const [settings, account] = await Promise.all([
    prisma.setting.findMany({
      where: {
        accountId,
        isDeleted: false,
        key: {
          in: [
            SETTING_KEYS.businessName,
            SETTING_KEYS.companyPhone,
            SETTING_KEYS.companyAddress,
            SETTING_KEYS.companyNote,
          ],
        },
      },
      select: { key: true, value: true },
    }),
    prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { name: true, phone: true, address: true },
    }),
  ]);

  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));

  return {
    businessName: (map[SETTING_KEYS.businessName] || account.name).trim(),
    phone: (map[SETTING_KEYS.companyPhone] || account.phone || "").trim(),
    address: (map[SETTING_KEYS.companyAddress] || account.address || "").trim(),
    receiptNote: (map[SETTING_KEYS.companyNote] || "").trim(),
  };
}

export function reportDateRangeFilters(from?: string, to?: string): string[] {
  const filters: string[] = [];
  if (from) filters.push(`From ${from}`);
  if (to) filters.push(`To ${to}`);
  return filters;
}

export function reportActiveFilter(active?: string): string | null {
  if (active === "yes") return "Status: Active";
  if (active === "no") return "Status: Inactive";
  return null;
}

export function compactReportFilters(
  ...parts: Array<string | null | undefined | false>
): string[] {
  return parts.filter((part): part is string => Boolean(part));
}

/** Browser/PDF save name: report title, created date, then any filters. */
export function buildReportDocumentName(
  title: string,
  filters: string[] = [],
  createdAt: Date = new Date(),
) {
  const ymd = [
    createdAt.getFullYear(),
    String(createdAt.getMonth() + 1).padStart(2, "0"),
    String(createdAt.getDate()).padStart(2, "0"),
  ].join("-");

  const parts = [title.trim(), ymd, ...filters.map((f) => f.trim()).filter(Boolean)];

  return parts
    .join(" - ")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatReportCreatedLabel(createdAt: Date = new Date()) {
  return `Created ${createdAt.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  })}`;
}
