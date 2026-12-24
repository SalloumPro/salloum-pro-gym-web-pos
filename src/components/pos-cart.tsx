"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createAttendance } from "@/app/actions/attendance";
import { createCustomerQuick } from "@/app/actions/customers";
import {
  AttendanceEntryFields,
  type AttendanceCustomerOption,
} from "@/components/attendance-entry-fields";
import { ExpiringMemberships, type MembershipRow } from "@/components/expiring-memberships";
import {
  IconBox,
  IconCalendarCheck,
  IconClose,
  IconDumbbell,
  IconPulse,
  IconReceipt,
  IconTag,
  IconTrash,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SearchableCombobox } from "@/components/ui/searchable-combobox";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { ageFromDobInput } from "@/lib/age";
import { formatDateTime, formatPaymentMethod, money } from "@/lib/format";

type DurationUnit = "HOUR" | "DAY" | "WEEK" | "MONTH" | "YEAR";
type PlanType = "DURATION" | "SESSIONS";

type CatalogItem = {
  id: string;
  name: string;
  salePrice: number;
  code?: string;
  barcodes?: string[];
  durationDays?: number;
  durationUnit?: DurationUnit;
  planType?: PlanType;
  sessionsCount?: number;
};
type CustomerOpt = { id: string; name: string; code: string };

type CartLineKind = "item" | "service" | "subscription" | "other";

type CartLine = {
  key: string;
  kind: CartLineKind;
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  startDate?: string;
  durationAmount?: number;
  durationUnit?: DurationUnit;
  planType?: PlanType;
  sessions?: number;
};

export type RecentReceipt = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  notes?: string | null;
  totalAmount: number;
  customerName: string | null;
};

export type EditableReceipt = {
  id: string;
  invoiceNumber: string;
  invoiceDate?: string;
  customerId: string | null;
  paymentMethod: string;
  lines: Array<{
    kind: CartLineKind;
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
};

const RECEIPT_LIMITS = [10, 20, 30, 50, 100] as const;
type ReceiptSortKey = "invoice" | "customer" | "date" | "payment" | "total";

const DURATION_OPTIONS: Array<{ value: DurationUnit; label: string }> = [
  { value: "HOUR", label: "Hours" },
  { value: "DAY", label: "Days" },
  { value: "WEEK", label: "Weeks" },
  { value: "MONTH", label: "Months" },
  { value: "YEAR", label: "Years" },
];

function toDateInputValue(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDateTimeLocalValue(value?: string | Date | null) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return toDateTimeLocalValue(new Date());
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dateTimeLocalToIso(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? trimmed : d.toISOString();
}

function parseDurationUnit(raw?: string): DurationUnit {
  if (raw === "HOUR" || raw === "DAY" || raw === "WEEK" || raw === "MONTH" || raw === "YEAR") {
    return raw;
  }
  return "DAY";
}

function subscriptionLineFields(product: CatalogItem | undefined) {
  const planType: PlanType = product?.planType === "SESSIONS" ? "SESSIONS" : "DURATION";
  return {
    planType,
    durationAmount: product?.durationDays ?? 30,
    durationUnit: parseDurationUnit(product?.durationUnit),
    sessions: planType === "SESSIONS" ? Math.max(1, product?.sessionsCount ?? 1) : undefined,
  };
}

export function PosCart({
  customers: initialCustomers,
  attendanceCustomers = [],
  items,
  services,
  subscriptions,
  recentReceipts,
  receiptLimit,
  expiringMemberships = [],
  nearExpiryDays = 7,
  canViewRecentReceipts = true,
  canViewExpiring = true,
  canAddAttendance = true,
  canAddCustomer = true,
  canDoCredit = true,
  editingReceipt,
  defaultTab = "item",
  showCustomers = true,
  showItems = true,
  showServices = true,
  showSubscriptions = true,
  currencyCode = "USD",
  otherCurrencyCode = "",
  currencyExchangeRate = 1,
  currencyExchangeOperation = "multiply",
}: {
  customers: CustomerOpt[];
  attendanceCustomers?: AttendanceCustomerOption[];
  items: CatalogItem[];
  services: CatalogItem[];
  subscriptions: CatalogItem[];
  recentReceipts: RecentReceipt[];
  receiptLimit: number;
  expiringMemberships?: MembershipRow[];
  nearExpiryDays?: number;
  canViewRecentReceipts?: boolean;
  canViewExpiring?: boolean;
  canAddAttendance?: boolean;
  canAddCustomer?: boolean;
  canDoCredit?: boolean;
  editingReceipt?: EditableReceipt | null;
  defaultTab?: CartLineKind;
  showCustomers?: boolean;
  showItems?: boolean;
  showServices?: boolean;
  showSubscriptions?: boolean;
  currencyCode?: string;
  otherCurrencyCode?: string;
  currencyExchangeRate?: number;
  currencyExchangeOperation?: "multiply" | "divide";
}) {
  const router = useRouter();
  const [showReceiptsModal, setShowReceiptsModal] = useState(false);
  const [showExpiringModal, setShowExpiringModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendancePending, startAttendanceTransition] = useTransition();
  const visibleTabs = useMemo(() => {
    const list: Array<[CartLineKind, string, ReactNode]> = [];
    if (showItems) list.push(["item", "Items", <IconBox key="item" />]);
    if (showSubscriptions) {
      list.push(["subscription", "Subscriptions", <IconPulse key="subscription" />]);
    }
    if (showServices) list.push(["service", "Services", <IconDumbbell key="service" />]);
    list.push(["other", "Other", <IconTag key="other" />]);
    return list;
  }, [showItems, showServices, showSubscriptions]);

  const resolvedDefaultTab: CartLineKind = visibleTabs.some(([id]) => id === defaultTab)
    ? defaultTab
    : visibleTabs[0][0];

  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState("");
  const [tab, setTab] = useState<CartLineKind>(resolvedDefaultTab);
  const [selectedId, setSelectedId] = useState("");
  const [otherDescription, setOtherDescription] = useState("");
  const [barcode, setBarcode] = useState("");
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState("");
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "WISH" | "CREDIT" | "PAY_OFF"
  >("CASH");
  const [invoiceDateTime, setInvoiceDateTime] = useState(toDateTimeLocalValue());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAge, setNewCustomerAge] = useState("");
  const [newCustomerDob, setNewCustomerDob] = useState("");
  const [newCustomerGender, setNewCustomerGender] = useState("UNSPECIFIED");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerNotes, setNewCustomerNotes] = useState("");
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [receiptSort, setReceiptSort] = useState<ReceiptSortKey>("date");
  const pendingCustomerIdRef = useRef<string | null>(null);

  const catalog =
    tab === "item" ? items : tab === "service" ? services : tab === "subscription" ? subscriptions : [];

  useEffect(() => {
    setCustomers((prev) => {
      const pendingId = pendingCustomerIdRef.current;
      if (pendingId && !initialCustomers.some((c) => c.id === pendingId)) {
        const local = prev.find((c) => c.id === pendingId);
        if (local) {
          return [...initialCustomers, local].sort((a, b) =>
            a.name.localeCompare(b.name),
          );
        }
      }
      return initialCustomers;
    });
    if (pendingCustomerIdRef.current) {
      setCustomerId(pendingCustomerIdRef.current);
      if (initialCustomers.some((c) => c.id === pendingCustomerIdRef.current)) {
        pendingCustomerIdRef.current = null;
      }
    }
  }, [initialCustomers]);

  useEffect(() => {
    if (!editingReceipt) return;
    setEditingId(editingReceipt.id);
    setEditingNumber(editingReceipt.invoiceNumber);
    setInvoiceDateTime(toDateTimeLocalValue(editingReceipt.invoiceDate));
    setCustomerId(editingReceipt.customerId ?? "");
    const pay = editingReceipt.paymentMethod;
    setPaymentMethod(
      pay === "WISH" || pay === "CREDIT" || pay === "PAY_OFF" ? pay : "CASH",
    );
    setCart(
      editingReceipt.lines
        .filter((l) => l.kind === "other" || Boolean(l.id))
        .map((l) => {
          const plan =
            l.kind === "subscription"
              ? subscriptions.find((s) => s.id === l.id)
              : undefined;
          return {
            key: `${l.kind}:${l.id}`,
            kind: l.kind,
            id: l.id,
            name: l.name,
            unitPrice: l.unitPrice,
            quantity:
              l.kind === "item" ? Math.max(0.01, Number(l.quantity) || 1) : 1,
            ...(l.kind === "subscription"
              ? {
                  startDate: toDateInputValue(
                    editingReceipt.invoiceDate
                      ? new Date(editingReceipt.invoiceDate)
                      : new Date(),
                  ),
                  ...subscriptionLineFields(plan),
                }
              : {}),
          };
        }),
    );
    setMessage(`Editing receipt ${editingReceipt.invoiceNumber}`);
    setError(null);
  }, [editingReceipt, subscriptions]);

  useEffect(() => {
    if (tab === "other") return;
    const product = catalog.find((c) => c.id === selectedId);
    if (product) setUnitPrice(String(product.salePrice));
    else setUnitPrice("");
  }, [selectedId, catalog, tab]);

  const total = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [cart],
  );

  const sortedReceipts = useMemo(() => {
    const list = [...recentReceipts];
    list.sort((a, b) => {
      if (receiptSort === "invoice") {
        return a.invoiceNumber.localeCompare(b.invoiceNumber, undefined, {
          numeric: true,
          sensitivity: "base",
        });
      }
      if (receiptSort === "customer") {
        return (a.customerName ?? "—").localeCompare(b.customerName ?? "—", undefined, {
          sensitivity: "base",
        });
      }
      if (receiptSort === "payment") {
        return a.paymentMethod.localeCompare(b.paymentMethod);
      }
      if (receiptSort === "total") {
        return b.totalAmount - a.totalAmount;
      }
      return new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime();
    });
    return list;
  }, [recentReceipts, receiptSort]);

  function resetForm(keepMessage?: string | null) {
    setCustomerId("");
    setTab(resolvedDefaultTab);
    setSelectedId("");
    setOtherDescription("");
    setBarcode("");
    setQty(1);
    setUnitPrice("");
    setPaymentMethod("CASH");
    setInvoiceDateTime(toDateTimeLocalValue());
    setCart([]);
    setEditingId(null);
    setEditingNumber(null);
    setShowNewCustomer(false);
    resetNewCustomerForm();
    setError(null);
    setMessage(keepMessage ?? null);
  }

  function pushCatalogLine(
    kind: Exclude<CartLineKind, "other">,
    product: CatalogItem,
    quantity: number,
    price: number,
  ) {
    setCart((prev) => {
      const existing = prev.find((l) => l.kind === kind && l.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.key === existing.key
            ? {
                ...l,
                quantity: kind === "item" ? l.quantity + quantity : 1,
                unitPrice: price,
                ...(kind === "subscription"
                  ? {
                      ...subscriptionLineFields(product),
                      startDate: l.startDate || toDateInputValue(),
                      durationAmount: l.durationAmount ?? product.durationDays ?? 30,
                      durationUnit:
                        l.durationUnit ?? parseDurationUnit(product.durationUnit),
                      sessions: l.sessions ?? subscriptionLineFields(product).sessions,
                    }
                  : {}),
              }
            : l,
        );
      }
      return [
        ...prev,
        {
          key: `${kind}:${product.id}`,
          kind,
          id: product.id,
          name: product.name,
          unitPrice: price,
          quantity,
          ...(kind === "subscription"
            ? { startDate: toDateInputValue(), ...subscriptionLineFields(product) }
            : {}),
        },
      ];
    });
  }

  function findItemByBarcode(code: string) {
    const needle = code.trim().toLowerCase();
    if (!needle) return null;
    return (
      items.find((item) => {
        if (item.code?.trim().toLowerCase() === needle) return true;
        return (item.barcodes ?? []).some((b) => b.trim().toLowerCase() === needle);
      }) ?? null
    );
  }

  function addItemFromBarcode() {
    const code = barcode.trim();
    if (!code) return;
    setError(null);
    setMessage(null);
    const product = findItemByBarcode(code);
    if (!product) {
      setError(`No item found for barcode "${code}"`);
      setBarcode("");
      requestAnimationFrame(() => barcodeInputRef.current?.focus());
      return;
    }
    const quantity = Number(qty);
    const addQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
    pushCatalogLine("item", product, addQty, product.salePrice);
    setSelectedId("");
    setUnitPrice("");
    setQty(1);
    setBarcode("");
    setMessage(`Added ${product.name}`);
    setTab(resolvedDefaultTab);
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  }

  function addLine() {
    setError(null);
    setMessage(null);
    const price = Number(unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid price");
      return;
    }

    if (tab === "other") {
      const description = otherDescription.trim();
      if (!description) {
        setError("Enter a description for the other line");
        return;
      }
      const key = `other:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
      setCart((prev) => [
        ...prev,
        {
          key,
          kind: "other",
          id: key,
          name: description,
          unitPrice: price,
          quantity: 1,
        },
      ]);
      setOtherDescription("");
      setUnitPrice("");
      return;
    }

    const product = catalog.find((c) => c.id === selectedId);
    if (!product) {
      setError("Select a product to add");
      return;
    }
    const quantity = tab === "item" ? Number(qty) : 1;
    if (tab === "item" && (!Number.isFinite(quantity) || quantity <= 0)) {
      setError("Enter a valid quantity");
      return;
    }
    pushCatalogLine(tab, product, quantity, price);
    setSelectedId("");
    setQty(1);
    setUnitPrice("");
  }

  function checkout() {
    setError(null);
    setMessage(null);
    if (!cart.length) {
      setError("Cart is empty");
      return;
    }
    const hasSubscription = cart.some((l) => l.kind === "subscription");
    if (!customerId && (hasSubscription || paymentMethod === "CREDIT")) {
      setError(
        hasSubscription && paymentMethod === "CREDIT"
          ? "Select a customer for subscription and credit sales"
          : hasSubscription
            ? "Select a customer before selling a subscription"
            : "Credit sale requires a customer",
      );
      return;
    }
    for (const line of cart) {
      if (line.kind !== "subscription") continue;
      if (!line.startDate) {
        setError(`Set a start date for ${line.name}`);
        return;
      }
      if (line.planType === "SESSIONS") {
        if (!line.sessions || line.sessions <= 0) {
          setError(`Set a valid number of sessions for ${line.name}`);
          return;
        }
      } else if (!line.durationAmount || line.durationAmount <= 0) {
        setError(`Set a valid duration for ${line.name}`);
        return;
      }
    }
    start(async () => {
      try {
        const res = await fetch("/api/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: customerId || null,
            paymentMethod,
            invoiceId: editingId,
            invoiceDate: dateTimeLocalToIso(invoiceDateTime),
            lines: cart.map((l) => ({
              kind: l.kind,
              id: l.id,
              name: l.name,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              startDate: l.startDate,
              durationAmount: l.durationAmount,
              durationUnit: l.durationUnit,
              sessions: l.sessions,
            })),
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          id?: string;
          invoiceNumber?: string;
        };
        if (!res.ok || !data.invoiceNumber) {
          throw new Error(data.error || "Could not save sale");
        }
        resetForm(
          editingId
            ? `Updated receipt ${data.invoiceNumber}`
            : `Saved receipt ${data.invoiceNumber}`,
        );
        router.replace(`/app/home?limit=${receiptLimit}`);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save sale");
      }
    });
  }

  function resetNewCustomerForm() {
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerAge("");
    setNewCustomerDob("");
    setNewCustomerGender("UNSPECIFIED");
    setNewCustomerAddress("");
    setNewCustomerNotes("");
    setCustomerError(null);
  }

  function saveQuickCustomer() {
    setCustomerError(null);
    setMessage(null);
    if (!newCustomerName.trim()) {
      setCustomerError("Customer full name is required");
      return;
    }
    start(async () => {
      try {
        const created = await createCustomerQuick({
          name: newCustomerName,
          phone: newCustomerPhone,
          age: newCustomerAge,
          dateOfBirth: newCustomerDob,
          gender: newCustomerGender,
          address: newCustomerAddress,
          notes: newCustomerNotes,
        });
        if (!created.ok) {
          setCustomerError(created.error);
          return;
        }
        pendingCustomerIdRef.current = created.id;
        setCustomers((prev) =>
          prev.some((c) => c.id === created.id)
            ? prev
            : [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
        );
        setCustomerId(created.id);
        setShowNewCustomer(false);
        resetNewCustomerForm();
        setMessage(`Customer ${created.code} added`);
        router.refresh();
      } catch (e) {
        setCustomerError(e instanceof Error ? e.message : "Could not add customer");
      }
    });
  }

  return (
    <div>
      <section className="flex min-h-[calc(100dvh-7.5rem)] flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-lg sm:text-xl">
              {editingNumber ? `Edit receipt ${editingNumber}` : "New sale receipt"}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Add items, services, and subscriptions data to create sales.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {canAddAttendance ? (
              <button
                type="button"
                onClick={() => {
                  setAttendanceError(null);
                  setShowAttendanceModal(true);
                }}
                title="Add attendance"
                aria-label="Add attendance"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/80 px-2.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] sm:px-3"
              >
                <IconCalendarCheck className="h-4 w-4 text-[var(--brand)]" />
                <span className="hidden sm:inline">Attendance</span>
              </button>
            ) : null}
            {canViewRecentReceipts ? (
              <button
                type="button"
                onClick={() => setShowReceiptsModal(true)}
                title={`Recent receipts (${recentReceipts.length})`}
                aria-label={`Recent receipts (${recentReceipts.length})`}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/80 px-2.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] sm:px-3"
              >
                <IconReceipt className="h-4 w-4 text-[var(--brand)]" />
                <span className="rounded-md bg-[var(--brand)]/15 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[var(--brand)]">
                  {recentReceipts.length}
                </span>
              </button>
            ) : null}
            {canViewExpiring ? (
              <button
                type="button"
                onClick={() => setShowExpiringModal(true)}
                title={`Expiring soon (${expiringMemberships.length})`}
                aria-label={`Expiring soon (${expiringMemberships.length})`}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/80 px-2.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--warning)]/50 hover:bg-[var(--warning-soft)] hover:text-[var(--warning)] sm:px-3"
              >
                <IconPulse className="h-4 w-4 text-[var(--warning)]" />
                <span className="rounded-md bg-[var(--warning)]/15 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[var(--warning)]">
                  {expiringMemberships.length}
                </span>
              </button>
            ) : null}
            {editingId ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  icon={<IconClose />}
                  onClick={() => {
                    resetForm();
                    router.replace(`/app/home?limit=${receiptLimit}`);
                  }}
                >
                  Cancel edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  icon={<IconTrash />}
                  className="border-rose-300 text-rose-700 hover:bg-rose-50"
                  disabled={pending}
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Delete receipt ${editingNumber ?? ""}? This cannot be undone.`,
                      )
                    ) {
                      return;
                    }
                    const invoiceId = editingId;
                    const invoiceNumber = editingNumber;
                    start(async () => {
                      try {
                        const res = await fetch("/api/sales", {
                          method: "DELETE",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ invoiceId }),
                        });
                        const data = (await res.json()) as {
                          error?: string;
                          invoiceNumber?: string;
                        };
                        if (!res.ok) {
                          throw new Error(data.error || "Could not delete receipt");
                        }
                        resetForm(
                          `Deleted receipt ${data.invoiceNumber ?? invoiceNumber ?? ""}`,
                        );
                        router.replace(`/app/home?limit=${receiptLimit}`);
                        router.refresh();
                      } catch (e) {
                        setError(
                          e instanceof Error ? e.message : "Could not delete receipt",
                        );
                      }
                    });
                  }}
                >
                  Delete receipt
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="min-w-0 space-y-3">
            {showCustomers ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Label htmlFor="pos-customer">Customer</Label>
                  {canAddCustomer ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-[var(--brand)] hover:underline"
                      onClick={() => {
                        setShowNewCustomer(true);
                        setCustomerError(null);
                      }}
                    >
                      + New customer
                    </button>
                  ) : null}
                </div>
                <SearchableCombobox
                  id="pos-customer"
                  value={customerId}
                  onChange={setCustomerId}
                  placeholder="Search or select customer…"
                  emptyText="No matching customers."
                  options={customers.map((c) => ({
                    id: c.id,
                    label: c.name,
                    detail: c.code,
                    keywords: c.code,
                  }))}
                />
              </div>
            ) : null}

            <Modal
              open={showNewCustomer}
              onClose={() => {
                if (pending) return;
                setShowNewCustomer(false);
                resetNewCustomerForm();
              }}
              title="New customer"
              description="The customer is selected on this receipt after saving."
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setShowNewCustomer(false);
                      resetNewCustomerForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="button" onClick={saveQuickCustomer} disabled={pending}>
                    {pending ? "Saving…" : "Save customer"}
                  </Button>
                </>
              }
            >
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label htmlFor="home-customer-name">Full name</Label>
                    <Input
                      id="home-customer-name"
                      value={newCustomerName}
                      onChange={(e) => {
                        setNewCustomerName(e.target.value);
                        if (customerError) setCustomerError(null);
                      }}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="home-customer-phone">Phone</Label>
                    <Input
                      id="home-customer-phone"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="home-customer-age">Age</Label>
                    <Input
                      id="home-customer-age"
                      type="number"
                      min="0"
                      step="1"
                      value={newCustomerAge}
                      disabled={Boolean(newCustomerDob)}
                      onChange={(e) => setNewCustomerAge(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="home-customer-dob">Date of birth</Label>
                    <Input
                      id="home-customer-dob"
                      type="date"
                      value={newCustomerDob}
                      onChange={(e) => {
                        const next = e.target.value;
                        setNewCustomerDob(next);
                        if (next) {
                          const calculated = ageFromDobInput(next);
                          setNewCustomerAge(
                            calculated === null ? "" : String(calculated),
                          );
                        }
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor="home-customer-gender">Gender</Label>
                    <Select
                      id="home-customer-gender"
                      value={newCustomerGender}
                      onChange={(e) => setNewCustomerGender(e.target.value)}
                    >
                      <option value="UNSPECIFIED">Unspecified</option>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="home-customer-address">Address</Label>
                    <Input
                      id="home-customer-address"
                      value={newCustomerAddress}
                      onChange={(e) => setNewCustomerAddress(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="home-customer-notes">Notes</Label>
                    <TextArea
                      id="home-customer-notes"
                      rows={3}
                      value={newCustomerNotes}
                      onChange={(e) => setNewCustomerNotes(e.target.value)}
                    />
                  </div>
                </div>
                {customerError ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {customerError}
                  </p>
                ) : null}
              </div>
            </Modal>

            <SegmentedTabs
              ariaLabel="Line type"
              tabs={visibleTabs}
              value={tab}
              onChange={(id) => {
                setTab(id);
                setSelectedId("");
                setOtherDescription("");
                setBarcode("");
                setUnitPrice("");
                setQty(1);
                if (id === "item") {
                  requestAnimationFrame(() => barcodeInputRef.current?.focus());
                }
              }}
            />

            {tab === "other" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="pos-other-description">Description</Label>
                  <TextArea
                    id="pos-other-description"
                    rows={3}
                    value={otherDescription}
                    onChange={(e) => setOtherDescription(e.target.value)}
                    placeholder="Describe this charge…"
                  />
                </div>
                <div>
                  <Label htmlFor="pos-price">Price ({currencyCode})</Label>
                  <Input
                    id="pos-price"
                    type="number"
                    min="0"
                    step="1"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="pos-product">Add to cart</Label>
                  <SearchableCombobox
                    id="pos-product"
                    value={selectedId}
                    onChange={setSelectedId}
                    placeholder={
                      tab === "item"
                        ? "Search or select item…"
                        : tab === "service"
                          ? "Search or select service…"
                          : "Search or select subscription…"
                    }
                    options={catalog.map((c) => ({
                      id: c.id,
                      label: c.name,
                      detail: `${money(c.salePrice)} ${currencyCode}`,
                      keywords: [c.code, ...(c.barcodes ?? [])].filter(Boolean).join(" "),
                    }))}
                  />
                </div>
                {tab === "item" ? (
                  <div className="sm:col-span-2">
                    <Label htmlFor="pos-barcode">Barcode scanner</Label>
                    <Input
                      ref={barcodeInputRef}
                      id="pos-barcode"
                      value={barcode}
                      autoComplete="off"
                      placeholder="Scan barcode to add item…"
                      onChange={(e) => setBarcode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addItemFromBarcode();
                        }
                      }}
                    />
                  </div>
                ) : null}
                <div>
                  <Label htmlFor="pos-price">Price ({currencyCode})</Label>
                  <Input
                    id="pos-price"
                    type="number"
                    min="0"
                    step="1"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    disabled={!selectedId}
                  />
                </div>
                {tab === "item" ? (
                  <div>
                    <Label htmlFor="pos-qty">Qty</Label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        className="!min-h-10 w-10 px-0"
                        onClick={() =>
                          setQty((q) => {
                            const next = q - 1;
                            return next > 0 ? next : q;
                          })
                        }
                      >
                        −
                      </Button>
                      <Input
                        id="pos-qty"
                        type="number"
                        min="0"
                        step="1"
                        value={qty}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setQty(Number.isFinite(next) ? next : 0);
                        }}
                        className="text-center"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        className="!min-h-10 w-10 px-0"
                        onClick={() => setQty((q) => q + 1)}
                      >
                        +
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            <Button type="button" variant="secondary" onClick={addLine} className="w-full">
              Add to cart
            </Button>
          </div>

          <div className="flex min-w-0 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
            <div className="mb-3 grid gap-3 border-b border-[var(--line)] pb-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor="pos-datetime">Sale date & time</Label>
                <Input
                  id="pos-datetime"
                  type="datetime-local"
                  value={invoiceDateTime}
                  onChange={(e) => setInvoiceDateTime(e.target.value)}
                  className="block min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                />
              </div>
              <div className="min-w-0">
                <Label htmlFor="pos-pay">Payment</Label>
                <Select
                  id="pos-pay"
                  value={paymentMethod}
                  disabled={paymentMethod === "PAY_OFF"}
                  onChange={(e) =>
                    setPaymentMethod(
                      e.target.value as "CASH" | "WISH" | "CREDIT" | "PAY_OFF",
                    )
                  }
                >
                  {paymentMethod === "PAY_OFF" ? (
                    <option value="PAY_OFF">Pay Off</option>
                  ) : null}
                  <option value="CASH">Cash</option>
                  <option value="WISH">Wish</option>
                  {canDoCredit || paymentMethod === "CREDIT" ? (
                    <option value="CREDIT">Credit</option>
                  ) : null}
                </Select>
                {paymentMethod === "CREDIT" && !customerId ? (
                  <p className="mt-1 text-xs text-[var(--warning)]">
                    Credit requires selecting a customer.
                  </p>
                ) : null}
              </div>
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Cart
            </p>
            {cart.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--ink-muted)]">No lines yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {cart.map((line) => (
                  <li
                    key={line.key}
                    className="flex items-start justify-between gap-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      {line.kind === "other" ? (
                        <Input
                          className="!min-h-8 py-1 text-sm font-medium"
                          value={line.name}
                          onChange={(e) =>
                            setCart((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, name: e.target.value } : l,
                              ),
                            )
                          }
                        />
                      ) : (
                        <p className="truncate font-medium">{line.name}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                        {line.kind === "item" ? (
                          <>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className="rounded border border-[var(--line)] px-1.5"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev.map((l) => {
                                      if (l.key !== line.key) return l;
                                      const next = l.quantity - 1;
                                      return {
                                        ...l,
                                        quantity: next > 0 ? next : l.quantity,
                                      };
                                    }),
                                  )
                                }
                              >
                                −
                              </button>
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                className="!min-h-8 w-20 py-1 text-center text-xs"
                                value={line.quantity}
                                onChange={(e) => {
                                  const next = Number(e.target.value);
                                  setCart((prev) =>
                                    prev.map((l) =>
                                      l.key === line.key
                                        ? {
                                            ...l,
                                            quantity:
                                              Number.isFinite(next) && next > 0
                                                ? next
                                                : l.quantity,
                                          }
                                        : l,
                                    ),
                                  );
                                }}
                              />
                              <button
                                type="button"
                                className="rounded border border-[var(--line)] px-1.5"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev.map((l) =>
                                      l.key === line.key
                                        ? { ...l, quantity: l.quantity + 1 }
                                        : l,
                                    ),
                                  )
                                }
                              >
                                +
                              </button>
                            </div>
                            <span>×</span>
                          </>
                        ) : null}
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          className="!min-h-8 w-24 py-1 text-xs"
                          value={line.unitPrice}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setCart((prev) =>
                              prev.map((l) =>
                                l.key === line.key
                                  ? {
                                      ...l,
                                      unitPrice: Number.isFinite(next) ? next : l.unitPrice,
                                    }
                                  : l,
                              ),
                            );
                          }}
                        />
                      </div>
                      {line.kind === "subscription" ? (
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <div>
                            <Label
                              htmlFor={`sub-start-${line.key}`}
                              className="text-[11px] text-[var(--ink-muted)]"
                            >
                              Start date
                            </Label>
                            <Input
                              id={`sub-start-${line.key}`}
                              type="date"
                              className="!min-h-8 py-1 text-xs"
                              value={line.startDate ?? ""}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? { ...l, startDate: e.target.value }
                                      : l,
                                  ),
                                )
                              }
                            />
                          </div>
                          {line.planType === "SESSIONS" ? (
                            <div className="sm:col-span-2">
                              <Label
                                htmlFor={`sub-sessions-${line.key}`}
                                className="text-[11px] text-[var(--ink-muted)]"
                              >
                                Sessions
                              </Label>
                              <Input
                                id={`sub-sessions-${line.key}`}
                                type="number"
                                min="1"
                                step="1"
                                className="!min-h-8 py-1 text-xs"
                                value={line.sessions ?? 1}
                                onChange={(e) => {
                                  const next = Number(e.target.value);
                                  setCart((prev) =>
                                    prev.map((l) =>
                                      l.key === line.key
                                        ? {
                                            ...l,
                                            sessions:
                                              Number.isFinite(next) && next > 0
                                                ? Math.floor(next)
                                                : l.sessions,
                                          }
                                        : l,
                                    ),
                                  );
                                }}
                              />
                            </div>
                          ) : (
                            <>
                              <div>
                                <Label
                                  htmlFor={`sub-duration-${line.key}`}
                                  className="text-[11px] text-[var(--ink-muted)]"
                                >
                                  Duration
                                </Label>
                                <Input
                                  id={`sub-duration-${line.key}`}
                                  type="number"
                                  min="1"
                                  step="1"
                                  className="!min-h-8 py-1 text-xs"
                                  value={line.durationAmount ?? 1}
                                  onChange={(e) => {
                                    const next = Number(e.target.value);
                                    setCart((prev) =>
                                      prev.map((l) =>
                                        l.key === line.key
                                          ? {
                                              ...l,
                                              durationAmount:
                                                Number.isFinite(next) && next > 0
                                                  ? Math.floor(next)
                                                  : l.durationAmount,
                                            }
                                          : l,
                                      ),
                                    );
                                  }}
                                />
                              </div>
                              <div>
                                <Label
                                  htmlFor={`sub-unit-${line.key}`}
                                  className="text-[11px] text-[var(--ink-muted)]"
                                >
                                  Unit
                                </Label>
                                <Select
                                  id={`sub-unit-${line.key}`}
                                  className="!min-h-8 py-1 text-xs"
                                  value={line.durationUnit ?? "DAY"}
                                  onChange={(e) =>
                                    setCart((prev) =>
                                      prev.map((l) =>
                                        l.key === line.key
                                          ? {
                                              ...l,
                                              durationUnit: parseDurationUnit(e.target.value),
                                            }
                                          : l,
                                      ),
                                    )
                                  }
                                >
                                  {DURATION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold">
                        {money(line.unitPrice * line.quantity)}
                      </span>
                      <button
                        type="button"
                        className="text-xs text-rose-600 hover:underline"
                        onClick={() =>
                          setCart((prev) => prev.filter((l) => l.key !== line.key))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto border-t border-[var(--line)] pt-3">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  Total
                </span>
                <div className="text-right">
                  <p className="font-[family-name:var(--font-display)] text-2xl text-[var(--brand)]">
                    {money(total)} {currencyCode}
                  </p>
                  {otherCurrencyCode && currencyExchangeRate > 0 ? (
                    <p className="text-xs font-semibold tabular-nums text-[var(--ink-muted)]">
                      {money(
                        currencyExchangeOperation === "divide"
                          ? total / currencyExchangeRate
                          : total * currencyExchangeRate,
                      )}{" "}
                      {otherCurrencyCode}
                    </p>
                  ) : null}
                </div>
              </div>

              <Button
                type="button"
                className="w-full"
                disabled={pending || cart.length === 0}
                onClick={checkout}
              >
                {pending
                  ? "Saving…"
                  : editingId
                    ? "Update receipt"
                    : "Complete sale"}
              </Button>
            </div>
          </div>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {message}
          </p>
        ) : null}
      </section>

      <Modal
        open={showReceiptsModal}
        onClose={() => setShowReceiptsModal(false)}
        title="Recent receipts"
        description="Click any receipt to load it for editing."
        size="lg"
      >
        <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
          <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-[var(--ink-muted)]">
            Sort by:
            <Select
              value={receiptSort}
              onChange={(e) => setReceiptSort(e.target.value as ReceiptSortKey)}
              className="!min-h-9 w-[150px] py-1"
            >
              <option value="date">Date/Time</option>
              <option value="invoice">Invoice number</option>
              <option value="customer">Customer</option>
              <option value="payment">Payment</option>
              <option value="total">Total amount</option>
            </Select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
            Show
            <Select
              value={String(receiptLimit)}
              onChange={(e) => {
                const next = Number(e.target.value);
                router.replace(
                  editingId
                    ? `/app/home?limit=${next}&receipt=${editingId}`
                    : `/app/home?limit=${next}`,
                );
              }}
              className="!min-h-9 w-[88px] py-1"
            >
              {RECEIPT_LIMITS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="space-y-2">
          {sortedReceipts.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No sales yet.</p>
          ) : (
            sortedReceipts.map((sale) => {
              const active = editingId === sale.id;
              return (
                <button
                  key={sale.id}
                  type="button"
                  onClick={() => {
                    setShowReceiptsModal(false);
                    router.replace(`/app/home?limit=${receiptLimit}&receipt=${sale.id}`);
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active
                      ? "bg-[var(--brand-soft)] ring-1 ring-[var(--brand)]"
                      : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{sale.invoiceNumber}</p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {sale.customerName ?? "—"} · {formatDateTime(sale.invoiceDate)} ·{" "}
                      {formatPaymentMethod(sale.paymentMethod, sale.notes)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold">{money(sale.totalAmount)}</p>
                </button>
              );
            })
          )}
        </div>
      </Modal>

      <Modal
        open={showExpiringModal}
        onClose={() => setShowExpiringModal(false)}
        title="Memberships expiring soon"
        size="lg"
      >
        <ExpiringMemberships
          rows={expiringMemberships}
          nearExpiryDays={nearExpiryDays}
          embedded
        />
      </Modal>

      <Modal
        open={showAttendanceModal}
        onClose={() => setShowAttendanceModal(false)}
        title="Add attendance"
        description="Record attendance for one or more customers on a day."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            setAttendanceError(null);
            startAttendanceTransition(async () => {
              try {
                await createAttendance(fd);
                setShowAttendanceModal(false);
                setMessage("Attendance recorded.");
                router.refresh();
              } catch (err) {
                setAttendanceError(
                  err instanceof Error ? err.message : "Could not save attendance",
                );
              }
            });
          }}
          className="space-y-4"
        >
          <AttendanceEntryFields customers={attendanceCustomers} />
          {attendanceError ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {attendanceError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowAttendanceModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={attendancePending}>
              {attendancePending ? "Saving…" : "Save attendance"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
