import { PageHeader } from "@/components/page-header";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { FeaturesForm } from "./features-form";
import { StoreSettingsForm } from "./store-settings-form";
import { UsersManager, type SettingsUserRow } from "./users-manager";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import {
  DEFAULT_SUBSCRIPTION_COLORS,
  PERMISSIONS,
  SETTING_KEYS,
  USER_PERMISSION_OPTIONS,
  type PermissionCode,
} from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/format";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.settings);
  const { tab } = await searchParams;
  const active = tab ?? "store";
  const accountId = session.user.accountId;

  const [settings, users, account] = await Promise.all([
    prisma.setting.findMany({ where: { accountId, isDeleted: false } }),
    prisma.user.findMany({
      where: { accountId, isDeleted: false },
      orderBy: { username: "asc" },
      include: {
        permissions: {
          where: { isDeleted: false },
          include: { permission: true },
        },
      },
    }),
    prisma.account.findUniqueOrThrow({ where: { id: accountId } }),
  ]);

  const isCurrentUserAdmin =
    session.user.isPlatform ||
    session.user.role === "ADMIN" ||
    session.user.role === "PLATFORM_ADMIN";

  const allowedPermissionCodes: PermissionCode[] = isCurrentUserAdmin
    ? USER_PERMISSION_OPTIONS.map((o) => o.code)
    : USER_PERMISSION_OPTIONS.map((o) => o.code).filter((code) =>
        session.user.permissions.includes(code),
      );

  const userRows: SettingsUserRow[] = users.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    lastLoginLabel: formatDateTime(u.lastLoginAt),
    permissionCodes: u.permissions.map((up) => up.permission.code as PermissionCode),
  }));

  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const get = (key: string, fallback = "") => map[key] ?? fallback;

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Sport club profile, currency defaults, and staff users for this account."
      />

      {active === "store" && (
        <StoreSettingsForm>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="businessName">Sport Club Name</Label>
              <Input
                id="businessName"
                name="businessName"
                defaultValue={get(SETTING_KEYS.businessName, account.name)}
                required
              />
            </div>
            <div>
              <Label htmlFor="companyPhone">Phone Number</Label>
              <Input
                id="companyPhone"
                name="companyPhone"
                defaultValue={get(SETTING_KEYS.companyPhone, account.phone ?? "")}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="companyAddress">Address</Label>
              <Input
                id="companyAddress"
                name="companyAddress"
                defaultValue={get(SETTING_KEYS.companyAddress, account.address ?? "")}
              />
            </div>
            <div>
              <Label htmlFor="accountExpiryDate">Account Expiry Date</Label>
              <Input
                id="accountExpiryDate"
                value={account.expiresAt ? formatDate(account.expiresAt) : "No expiry"}
                readOnly
                disabled
              />
            </div>
          </div>
          <div>
            <Label htmlFor="companyNote">Report/Receipt Note</Label>
            <TextArea
              id="companyNote"
              name="companyNote"
              rows={3}
              defaultValue={get(SETTING_KEYS.companyNote)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="currencyCode">Currency</Label>
              <Input
                id="currencyCode"
                name="currencyCode"
                defaultValue={get(SETTING_KEYS.currencyCode, "USD")}
              />
            </div>
            <div>
              <Label htmlFor="otherCurrencyCode">Other Currency</Label>
              <Input
                id="otherCurrencyCode"
                name="otherCurrencyCode"
                defaultValue={get(SETTING_KEYS.otherCurrencyCode, "LBP")}
              />
            </div>
            <div>
              <Label htmlFor="currencyExchangeRate">Exchange Amount</Label>
              <Input
                id="currencyExchangeRate"
                name="currencyExchangeRate"
                type="number"
                step="any"
                min="0"
                defaultValue={get(SETTING_KEYS.currencyExchangeRate, "1")}
              />
            </div>
            <div>
              <Label htmlFor="currencyExchangeOperation">Exchange Calculation</Label>
              <Select
                id="currencyExchangeOperation"
                name="currencyExchangeOperation"
                defaultValue={get(SETTING_KEYS.currencyExchangeOperation, "multiply")}
              >
                <option value="multiply">Exchange × Total</option>
                <option value="divide">Total ÷ Exchange</option>
              </Select>
            </div>
          </div>
        </StoreSettingsForm>
      )}

      {active === "features" && (
        <FeaturesForm
          initial={{
            subscriptionColorExpired: get(
              SETTING_KEYS.subscriptionColorExpired,
              DEFAULT_SUBSCRIPTION_COLORS.expired,
            ),
            subscriptionColorNearExpiry: get(
              SETTING_KEYS.subscriptionColorNearExpiry,
              DEFAULT_SUBSCRIPTION_COLORS.nearExpiry,
            ),
            subscriptionColorUnsubscribed: get(
              SETTING_KEYS.subscriptionColorUnsubscribed,
              DEFAULT_SUBSCRIPTION_COLORS.unsubscribed,
            ),
            subscriptionColorSubscribed: get(
              SETTING_KEYS.subscriptionColorSubscribed,
              DEFAULT_SUBSCRIPTION_COLORS.subscribed,
            ),
            nearExpiryDays: get(SETTING_KEYS.nearExpiryDays, "7"),
            homeDefaultTab: get(SETTING_KEYS.homeDefaultTab, "subscriptions"),
            homeShowCustomers: get(SETTING_KEYS.homeShowCustomers, "true") === "true",
            homeShowSubscriptions: get(SETTING_KEYS.homeShowSubscriptions, "true") === "true",
            homeShowItems: get(SETTING_KEYS.homeShowItems, "true") === "true",
            homeShowServices: get(SETTING_KEYS.homeShowServices, "true") === "true",
          }}
        />
      )}

      {active === "users" && (
        <UsersManager
          users={userRows}
          currentUserId={session.user.id}
          accountName={account.name}
          canViewPassword={Boolean(session.user.isPlatform)}
          allowedPermissionCodes={allowedPermissionCodes}
        />
      )}
    </div>
  );
}
