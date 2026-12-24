export const PERMISSIONS = {
  customersData: "customers.data",
  itemsData: "items.data",
  servicesData: "services.data",
  subscriptionsData: "subscriptions.data",
  receiptsData: "receipts.data",
  suppliersData: "suppliers.data",
  expensesData: "expenses.data",
  addPurchases: "purchases.add",
  cashDrawer: "cashdrawer",
  settings: "settings",
  addCustomer: "customers.add",
  addItem: "items.add",
  addService: "services.add",
  addSubscription: "subscriptions.add",
  doDebts: "receipt.debts",
  doHold: "receipt.hold",
  recentReceipts: "home.recentreceipts",
  expiringMemberships: "home.expiring",
  attendanceData: "attendance.data",
  manageAccounts: "platform.accounts",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_DEFINITIONS: {
  code: PermissionCode;
  name: string;
  module: string;
}[] = [
  { code: PERMISSIONS.customersData, name: "Customers Data", module: "Customers" },
  { code: PERMISSIONS.itemsData, name: "Items Data", module: "Items" },
  { code: PERMISSIONS.servicesData, name: "Services Data", module: "Services" },
  { code: PERMISSIONS.subscriptionsData, name: "Subscriptions Data", module: "Subscriptions" },
  { code: PERMISSIONS.receiptsData, name: "Receipts Data", module: "Accounting" },
  { code: PERMISSIONS.suppliersData, name: "Suppliers Data", module: "Accounting" },
  { code: PERMISSIONS.expensesData, name: "Expenses Data", module: "Accounting" },
  { code: PERMISSIONS.addPurchases, name: "Add Purchases", module: "Accounting" },
  { code: PERMISSIONS.cashDrawer, name: "Cash Drawer", module: "Accounting" },
  { code: PERMISSIONS.settings, name: "Settings", module: "Settings" },
  { code: PERMISSIONS.addCustomer, name: "Add Customer", module: "Customers" },
  { code: PERMISSIONS.addItem, name: "Add Item", module: "Items" },
  { code: PERMISSIONS.addService, name: "Add Service", module: "Services" },
  { code: PERMISSIONS.addSubscription, name: "Add Subscription", module: "Subscriptions" },
  { code: PERMISSIONS.doDebts, name: "Do Debts Receipt", module: "Sales" },
  { code: PERMISSIONS.doHold, name: "Do Hold Receipt", module: "Sales" },
  { code: PERMISSIONS.recentReceipts, name: "Recent Receipts", module: "Sales" },
  { code: PERMISSIONS.expiringMemberships, name: "Memberships Expiring Soon", module: "Sales" },
  { code: PERMISSIONS.attendanceData, name: "Attendance Sheet", module: "Attendance" },
  { code: PERMISSIONS.manageAccounts, name: "Manage Tenant Accounts", module: "Platform" },
];

export const USER_PERMISSION_OPTIONS: { code: PermissionCode; label: string }[] = [
  { code: PERMISSIONS.customersData, label: "Customers" },
  { code: PERMISSIONS.subscriptionsData, label: "Subscriptions" },
  { code: PERMISSIONS.itemsData, label: "Items" },
  { code: PERMISSIONS.servicesData, label: "Services" },
  { code: PERMISSIONS.receiptsData, label: "Receipts" },
  { code: PERMISSIONS.addPurchases, label: "Purchases" },
  { code: PERMISSIONS.suppliersData, label: "Suppliers" },
  { code: PERMISSIONS.cashDrawer, label: "Cash Drawer" },
  { code: PERMISSIONS.settings, label: "Settings" },
  { code: PERMISSIONS.addCustomer, label: "Add Customer" },
  { code: PERMISSIONS.addSubscription, label: "Add Subscription" },
  { code: PERMISSIONS.addItem, label: "Add Item" },
  { code: PERMISSIONS.addService, label: "Add Service" },
  { code: PERMISSIONS.doDebts, label: "Do Credits" },
  { code: PERMISSIONS.recentReceipts, label: "Recent Receipts" },
  { code: PERMISSIONS.expiringMemberships, label: "Memberships Expiring Soon" },
  { code: PERMISSIONS.attendanceData, label: "Attendance Sheet" },
];

export type AccessUser = { role: string; isPlatform: boolean; permissions: string[] };

export function isAdminUser(user: AccessUser) {
  return user.isPlatform || user.role === "ADMIN" || user.role === "PLATFORM_ADMIN";
}

/** Permission codes the user holds; admins hold every code. */
export function grantedPermissionCodes(user: AccessUser): PermissionCode[] {
  if (isAdminUser(user)) return Object.values(PERMISSIONS);
  return Object.values(PERMISSIONS).filter((code) => user.permissions.includes(code));
}

export const SETTING_KEYS = {
  businessName: "Store.BusinessName",
  companyName: "Store.CompanyName",
  companyAddress: "Store.CompanyAddress",
  companyPhone: "Store.CompanyPhone",
  companyNote: "Store.CompanyNote",
  logoUrl: "Store.LogoUrl",
  cultureName: "Store.CultureName",
  taxMode: "Store.TaxMode",
  taxDefaultRate: "Store.TaxDefaultRate",
  priceDecimalDigits: "Store.PriceDecimalDigits",
  currencyCode: "Store.CurrencyCode",
  otherCurrencyCode: "Store.OtherCurrencyCode",
  currencyExchangeRate: "Store.CurrencyExchangeRate",
  currencyExchangeOperation: "Store.CurrencyExchangeOperation",
  receiptPrintAutomation: "Store.ReceiptPrintAutomation",
  homeShowCustomers: "Home.ShowCustomers",
  homeShowItems: "Home.ShowItems",
  homeShowServices: "Home.ShowServices",
  homeShowSubscriptions: "Home.ShowSubscriptions",
  homeDefaultTab: "Home.DefaultTab",
  subscriptionColorExpired: "Features.SubscriptionColorExpired",
  subscriptionColorNearExpiry: "Features.SubscriptionColorNearExpiry",
  subscriptionColorUnsubscribed: "Features.SubscriptionColorUnsubscribed",
  subscriptionColorSubscribed: "Features.SubscriptionColorSubscribed",
  nearExpiryDays: "Features.NearExpiryDays",
} as const;

export const DEFAULT_SUBSCRIPTION_COLORS = {
  expired: "#fecaca",
  nearExpiry: "#fef9c3",
  unsubscribed: "#e5e7eb",
  subscribed: "#dcfce7",
} as const;
