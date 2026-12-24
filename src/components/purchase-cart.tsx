"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createSupplierQuick,
  deletePurchaseAction,
  savePurchaseAction,
} from "@/app/actions/accounting";
import { IconReceipt } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SearchableCombobox } from "@/components/ui/searchable-combobox";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { formatDateTime, formatPaymentMethod, money } from "@/lib/format";

type CatalogItem = {
  id: string;
  name: string;
  costPrice: number;
  code?: string;
  barcodes?: string[];
};
type SupplierOpt = { id: string; name: string; code: string };

type CartLineKind = "item" | "other";
const PURCHASE_TABS: readonly (readonly [CartLineKind, string])[] = [
  ["item", "Items"],
  ["other", "Other"],
];
type PaymentMethod = "CASH" | "WISH" | "CREDIT";

type CartLine = {
  key: string;
  kind: CartLineKind;
  id: string;
  name: string;
  unitCost: number;
  quantity: number;
};

export type RecentPurchase = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  totalAmount: number;
  supplierName: string | null;
  /** Customer debt pay-off (a sales receipt); edited from the Home page. */
  isPayOff?: boolean;
};

export type EditablePurchase = {
  id: string;
  invoiceNumber: string;
  invoiceDate?: string;
  supplierId: string | null;
  paymentMethod: string;
  lines: Array<{
    kind: CartLineKind;
    id: string;
    name: string;
    quantity: number;
    unitCost: number;
  }>;
};

const RECEIPT_LIMITS = [10, 20, 30, 50, 100] as const;
type ReceiptSortKey = "invoice" | "supplier" | "date" | "payment" | "total";

const BASE_PATH = "/app/accounting/purchases";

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

function parsePayment(raw: string): PaymentMethod {
  return raw === "WISH" || raw === "CREDIT" ? raw : "CASH";
}

export function PurchaseCart({
  suppliers: initialSuppliers,
  items,
  recentReceipts,
  receiptLimit,
  editingReceipt,
  currencyCode = "USD",
  otherCurrencyCode = "",
  currencyExchangeRate = 1,
  currencyExchangeOperation = "multiply",
}: {
  suppliers: SupplierOpt[];
  items: CatalogItem[];
  recentReceipts: RecentPurchase[];
  receiptLimit: number;
  editingReceipt?: EditablePurchase | null;
  currencyCode?: string;
  otherCurrencyCode?: string;
  currencyExchangeRate?: number;
  currencyExchangeOperation?: "multiply" | "divide";
}) {
  const router = useRouter();
  const [showReceiptsModal, setShowReceiptsModal] = useState(false);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [supplierId, setSupplierId] = useState("");
  const [tab, setTab] = useState<CartLineKind>("item");
  const [selectedId, setSelectedId] = useState("");
  const [otherDescription, setOtherDescription] = useState("");
  const [barcode, setBarcode] = useState("");
  const [qty, setQty] = useState(1);
  const [unitCost, setUnitCost] = useState("");
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [invoiceDateTime, setInvoiceDateTime] = useState(toDateTimeLocalValue());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierContact, setNewSupplierContact] = useState("");
  const [newSupplierAddress, setNewSupplierAddress] = useState("");
  const [supplierError, setSupplierError] = useState<string | null>(null);
  const [receiptSort, setReceiptSort] = useState<ReceiptSortKey>("date");
  const pendingSupplierIdRef = useRef<string | null>(null);

  useEffect(() => {
    setSuppliers((prev) => {
      const pendingId = pendingSupplierIdRef.current;
      if (pendingId && !initialSuppliers.some((s) => s.id === pendingId)) {
        const local = prev.find((s) => s.id === pendingId);
        if (local) {
          return [...initialSuppliers, local].sort((a, b) => a.name.localeCompare(b.name));
        }
      }
      return initialSuppliers;
    });
    if (pendingSupplierIdRef.current) {
      setSupplierId(pendingSupplierIdRef.current);
      if (initialSuppliers.some((s) => s.id === pendingSupplierIdRef.current)) {
        pendingSupplierIdRef.current = null;
      }
    }
  }, [initialSuppliers]);

  const [loadedEditing, setLoadedEditing] = useState<EditablePurchase | null>(null);
  if (editingReceipt && editingReceipt !== loadedEditing) {
    setLoadedEditing(editingReceipt);
    setEditingId(editingReceipt.id);
    setEditingNumber(editingReceipt.invoiceNumber);
    setInvoiceDateTime(toDateTimeLocalValue(editingReceipt.invoiceDate));
    setSupplierId(editingReceipt.supplierId ?? "");
    setPaymentMethod(parsePayment(editingReceipt.paymentMethod));
    setCart(
      editingReceipt.lines.map((l, index) => ({
        key: l.kind === "item" ? `item:${l.id}` : `other:${l.id}:${index}`,
        kind: l.kind,
        id: l.id,
        name: l.name,
        unitCost: l.unitCost,
        quantity: Math.max(0.01, Number(l.quantity) || 1),
      })),
    );
    setMessage(`Editing purchase ${editingReceipt.invoiceNumber}`);
    setError(null);
  }

  const total = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitCost * line.quantity, 0),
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
      if (receiptSort === "supplier") {
        return (a.supplierName ?? "").localeCompare(b.supplierName ?? "", undefined, {
          sensitivity: "base",
        });
      }
      if (receiptSort === "payment") return a.paymentMethod.localeCompare(b.paymentMethod);
      if (receiptSort === "total") return b.totalAmount - a.totalAmount;
      return new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime();
    });
    return list;
  }, [recentReceipts, receiptSort]);

  function resetNewSupplierForm() {
    setNewSupplierName("");
    setNewSupplierPhone("");
    setNewSupplierContact("");
    setNewSupplierAddress("");
    setSupplierError(null);
  }

  function resetForm(keepMessage?: string | null) {
    setSupplierId("");
    setTab("item");
    setSelectedId("");
    setOtherDescription("");
    setBarcode("");
    setQty(1);
    setUnitCost("");
    setPaymentMethod("CASH");
    setInvoiceDateTime(toDateTimeLocalValue());
    setCart([]);
    setEditingId(null);
    setEditingNumber(null);
    setShowNewSupplier(false);
    resetNewSupplierForm();
    setError(null);
    setMessage(keepMessage ?? null);
  }

  function pushItemLine(product: CatalogItem, quantity: number, cost: number) {
    setCart((prev) => {
      const existing = prev.find((l) => l.kind === "item" && l.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.key === existing.key
            ? { ...l, quantity: l.quantity + quantity, unitCost: cost }
            : l,
        );
      }
      return [
        ...prev,
        {
          key: `item:${product.id}`,
          kind: "item",
          id: product.id,
          name: product.name,
          unitCost: cost,
          quantity,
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
    pushItemLine(product, Number.isFinite(quantity) && quantity > 0 ? quantity : 1, product.costPrice);
    setSelectedId("");
    setUnitCost("");
    setQty(1);
    setBarcode("");
    setMessage(`Added ${product.name}`);
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  }

  function addLine() {
    setError(null);
    setMessage(null);
    const cost = Number(unitCost);
    if (!Number.isFinite(cost) || cost < 0) {
      setError("Enter a valid cost");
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
        { key, kind: "other", id: key, name: description, unitCost: cost, quantity: 1 },
      ]);
      setOtherDescription("");
      setUnitCost("");
      return;
    }

    const product = items.find((c) => c.id === selectedId);
    if (!product) {
      setError("Select an item to add");
      return;
    }
    const quantity = Number(qty);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError("Enter a valid quantity");
      return;
    }
    pushItemLine(product, quantity, cost);
    setSelectedId("");
    setQty(1);
    setUnitCost("");
  }

  function checkout() {
    setError(null);
    setMessage(null);
    if (!cart.length) {
      setError("Cart is empty");
      return;
    }
    if (paymentMethod === "CREDIT" && !supplierId) {
      setError("Credit purchase requires a supplier");
      return;
    }
    start(async () => {
      try {
        const saved = await savePurchaseAction({
          supplierId: supplierId || null,
          paymentMethod,
          invoiceId: editingId,
          invoiceDate: dateTimeLocalToIso(invoiceDateTime),
          lines: cart.map((l) => ({
            kind: l.kind,
            id: l.id,
            name: l.name,
            quantity: l.quantity,
            unitCost: l.unitCost,
          })),
        });
        resetForm(
          editingId
            ? `Updated purchase ${saved.invoiceNumber}`
            : `Saved purchase ${saved.invoiceNumber}`,
        );
        router.replace(`${BASE_PATH}?limit=${receiptLimit}`);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save purchase");
      }
    });
  }

  function deleteEditing() {
    if (!editingId) return;
    if (!window.confirm(`Delete purchase ${editingNumber ?? ""}? This cannot be undone.`)) {
      return;
    }
    const id = editingId;
    start(async () => {
      try {
        const res = await deletePurchaseAction(id);
        resetForm(`Deleted purchase ${res.invoiceNumber}`);
        router.replace(`${BASE_PATH}?limit=${receiptLimit}`);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not delete purchase");
      }
    });
  }

  function saveQuickSupplier() {
    setSupplierError(null);
    setMessage(null);
    if (!newSupplierName.trim()) {
      setSupplierError("Supplier name is required");
      return;
    }
    start(async () => {
      try {
        const created = await createSupplierQuick({
          name: newSupplierName,
          phone: newSupplierPhone,
          contactPerson: newSupplierContact,
          address: newSupplierAddress,
        });
        if (!created.ok) {
          setSupplierError(created.error);
          return;
        }
        pendingSupplierIdRef.current = created.id;
        setSuppliers((prev) =>
          prev.some((s) => s.id === created.id)
            ? prev
            : [...prev, { id: created.id, code: created.code, name: created.name }].sort(
                (a, b) => a.name.localeCompare(b.name),
              ),
        );
        setSupplierId(created.id);
        setShowNewSupplier(false);
        resetNewSupplierForm();
        setMessage(`Supplier ${created.code} added`);
        router.refresh();
      } catch (e) {
        setSupplierError(e instanceof Error ? e.message : "Could not add supplier");
      }
    });
  }

  return (
    <div>
      <section className="flex min-h-[calc(100dvh-7.5rem)] flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-lg sm:text-xl">
              {editingNumber ? `Edit purchase ${editingNumber}` : "New purchase receipt"}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Add items and other costs to create purchases.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowReceiptsModal(true)}
              title={`Purchase receipts (${recentReceipts.length})`}
              aria-label={`Purchase receipts (${recentReceipts.length})`}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/80 px-2.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] sm:px-3"
            >
              <IconReceipt className="h-4 w-4 text-[var(--brand)]" />
              <span className="rounded-md bg-[var(--brand)]/15 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[var(--brand)]">
                {recentReceipts.length}
              </span>
            </button>
            {editingId ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    resetForm();
                    router.replace(`${BASE_PATH}?limit=${receiptLimit}`);
                  }}
                >
                  Cancel edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-300 text-rose-700 hover:bg-rose-50"
                  disabled={pending}
                  onClick={deleteEditing}
                >
                  Delete purchase
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <Label htmlFor="purchase-supplier">Supplier</Label>
                <button
                  type="button"
                  className="text-xs font-medium text-[var(--brand)] hover:underline"
                  onClick={() => {
                    setShowNewSupplier(true);
                    setSupplierError(null);
                  }}
                >
                  + New supplier
                </button>
              </div>
              <SearchableCombobox
                id="purchase-supplier"
                value={supplierId}
                onChange={setSupplierId}
                placeholder="Search or select supplier…"
                emptyText="No matching suppliers."
                options={suppliers.map((s) => ({
                  id: s.id,
                  label: s.name,
                  detail: s.code,
                  keywords: s.code,
                }))}
              />
            </div>

            <Modal
              open={showNewSupplier}
              onClose={() => {
                if (pending) return;
                setShowNewSupplier(false);
                resetNewSupplierForm();
              }}
              title="New supplier"
              description="The supplier is selected on this purchase after saving."
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setShowNewSupplier(false);
                      resetNewSupplierForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="button" onClick={saveQuickSupplier} disabled={pending}>
                    {pending ? "Saving…" : "Save supplier"}
                  </Button>
                </>
              }
            >
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label htmlFor="purchase-supplier-name">Name</Label>
                    <Input
                      id="purchase-supplier-name"
                      value={newSupplierName}
                      onChange={(e) => {
                        setNewSupplierName(e.target.value);
                        if (supplierError) setSupplierError(null);
                      }}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="purchase-supplier-phone">Phone</Label>
                    <Input
                      id="purchase-supplier-phone"
                      value={newSupplierPhone}
                      onChange={(e) => setNewSupplierPhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="purchase-supplier-contact">Contact</Label>
                    <Input
                      id="purchase-supplier-contact"
                      value={newSupplierContact}
                      onChange={(e) => setNewSupplierContact(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="purchase-supplier-address">Address</Label>
                    <Input
                      id="purchase-supplier-address"
                      value={newSupplierAddress}
                      onChange={(e) => setNewSupplierAddress(e.target.value)}
                    />
                  </div>
                </div>
                {supplierError ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {supplierError}
                  </p>
                ) : null}
              </div>
            </Modal>

            <SegmentedTabs
              ariaLabel="Line type"
              tabs={PURCHASE_TABS}
              value={tab}
              onChange={(id) => {
                setTab(id);
                setSelectedId("");
                setOtherDescription("");
                setBarcode("");
                setUnitCost("");
                setQty(1);
                if (id === "item") {
                  requestAnimationFrame(() => barcodeInputRef.current?.focus());
                }
              }}
            />

            {tab === "other" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="purchase-other-description">Description</Label>
                  <TextArea
                    id="purchase-other-description"
                    rows={3}
                    value={otherDescription}
                    onChange={(e) => setOtherDescription(e.target.value)}
                    placeholder="Describe this cost…"
                  />
                </div>
                <div>
                  <Label htmlFor="purchase-cost">Cost ({currencyCode})</Label>
                  <Input
                    id="purchase-cost"
                    type="number"
                    min="0"
                    step="1"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="purchase-product">Add to cart</Label>
                  <SearchableCombobox
                    id="purchase-product"
                    value={selectedId}
                    onChange={(id) => {
                      setSelectedId(id);
                      const product = items.find((c) => c.id === id);
                      setUnitCost(product ? String(product.costPrice) : "");
                    }}
                    placeholder="Search or select item…"
                    options={items.map((c) => ({
                      id: c.id,
                      label: c.name,
                      detail: `${money(c.costPrice)} ${currencyCode}`,
                      keywords: [c.code, ...(c.barcodes ?? [])].filter(Boolean).join(" "),
                    }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="purchase-barcode">Barcode scanner</Label>
                  <Input
                    ref={barcodeInputRef}
                    id="purchase-barcode"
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
                <div>
                  <Label htmlFor="purchase-cost">Cost ({currencyCode})</Label>
                  <Input
                    id="purchase-cost"
                    type="number"
                    min="0"
                    step="1"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    disabled={!selectedId}
                  />
                </div>
                <div>
                  <Label htmlFor="purchase-qty">Qty</Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="!min-h-10 w-10 px-0"
                      onClick={() => setQty((q) => (q - 1 > 0 ? q - 1 : q))}
                    >
                      −
                    </Button>
                    <Input
                      id="purchase-qty"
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
              </div>
            )}

            <Button type="button" variant="secondary" onClick={addLine} className="w-full">
              Add to cart
            </Button>
          </div>

          <div className="flex flex-col rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
            <div className="mb-3 grid gap-3 border-b border-[var(--line)] pb-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="purchase-datetime">Purchase date & time</Label>
                <Input
                  id="purchase-datetime"
                  type="datetime-local"
                  value={invoiceDateTime}
                  onChange={(e) => setInvoiceDateTime(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="purchase-pay">Payment</Label>
                <Select
                  id="purchase-pay"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(parsePayment(e.target.value))}
                >
                  <option value="CASH">Cash</option>
                  <option value="WISH">Wish</option>
                  <option value="CREDIT">Credit</option>
                </Select>
                {paymentMethod === "CREDIT" && !supplierId ? (
                  <p className="mt-1 text-xs text-[var(--warning)]">
                    Credit requires selecting a supplier.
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
                                    prev.map((l) =>
                                      l.key !== line.key
                                        ? l
                                        : {
                                            ...l,
                                            quantity:
                                              l.quantity - 1 > 0 ? l.quantity - 1 : l.quantity,
                                          },
                                    ),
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
                          value={line.unitCost}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setCart((prev) =>
                              prev.map((l) =>
                                l.key === line.key
                                  ? { ...l, unitCost: Number.isFinite(next) ? next : l.unitCost }
                                  : l,
                              ),
                            );
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold">
                        {money(line.unitCost * line.quantity)}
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
                {pending ? "Saving…" : editingId ? "Update purchase" : "Complete purchase"}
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
        title="Purchase receipts"
        description="Click any purchase to load it for editing."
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
              <option value="supplier">Supplier</option>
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
                    ? `${BASE_PATH}?limit=${next}&receipt=${editingId}`
                    : `${BASE_PATH}?limit=${next}`,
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
            <p className="text-sm text-[var(--ink-muted)]">No purchases yet.</p>
          ) : (
            sortedReceipts.map((p) => {
              const active = editingId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setShowReceiptsModal(false);
                    if (p.isPayOff) {
                      router.push(`/app/home?receipt=${p.id}`);
                      return;
                    }
                    router.replace(`${BASE_PATH}?limit=${receiptLimit}&receipt=${p.id}`);
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active
                      ? "bg-[var(--brand-soft)] ring-1 ring-[var(--brand)]"
                      : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.invoiceNumber}</p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {p.supplierName ?? (p.isPayOff ? "—" : "No supplier")} ·{" "}
                      {formatDateTime(p.invoiceDate)} ·{" "}
                      {p.isPayOff ? "Pay Off" : formatPaymentMethod(p.paymentMethod)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold">{money(p.totalAmount)}</p>
                </button>
              );
            })
          )}
        </div>
      </Modal>
    </div>
  );
}
