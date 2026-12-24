"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconChevronRight } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { saveFeatureSettings } from "@/app/actions/settings";
import { cn } from "@/lib/format";

type HomeVisibilityKey =
  | "homeShowCustomers"
  | "homeShowSubscriptions"
  | "homeShowServices"
  | "homeShowItems";

const HOME_VISIBILITY_OPTIONS: { key: HomeVisibilityKey; label: string }[] = [
  { key: "homeShowCustomers", label: "Customers" },
  { key: "homeShowSubscriptions", label: "Subscriptions" },
  { key: "homeShowServices", label: "Services" },
  { key: "homeShowItems", label: "Items" },
];

export type FeaturesFormValues = {
  subscriptionColorExpired: string;
  subscriptionColorNearExpiry: string;
  subscriptionColorUnsubscribed: string;
  subscriptionColorSubscribed: string;
  nearExpiryDays: string;
  homeDefaultTab: string;
  homeShowCustomers: boolean;
  homeShowSubscriptions: boolean;
  homeShowItems: boolean;
  homeShowServices: boolean;
};

export function FeaturesForm({ initial }: { initial: FeaturesFormValues }) {
  const router = useRouter();
  const [expiredColor, setExpiredColor] = useState(initial.subscriptionColorExpired);
  const [nearColor, setNearColor] = useState(initial.subscriptionColorNearExpiry);
  const [unsubColor, setUnsubColor] = useState(initial.subscriptionColorUnsubscribed);
  const [subColor, setSubColor] = useState(initial.subscriptionColorSubscribed);
  const [visibleOnHome, setVisibleOnHome] = useState<HomeVisibilityKey[]>(() => {
    const list: HomeVisibilityKey[] = [];
    if (initial.homeShowCustomers) list.push("homeShowCustomers");
    if (initial.homeShowCustomers && initial.homeShowSubscriptions) {
      list.push("homeShowSubscriptions");
    }
    if (initial.homeShowServices) list.push("homeShowServices");
    if (initial.homeShowItems) list.push("homeShowItems");
    return list;
  });
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const visibilityRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!visibilityOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (!visibilityRef.current?.contains(e.target as Node)) {
        setVisibilityOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [visibilityOpen]);

  const customersChecked = visibleOnHome.includes("homeShowCustomers");

  function toggleVisibility(key: HomeVisibilityKey) {
    setVisibleOnHome((prev) => {
      const has = prev.includes(key);
      if (key === "homeShowSubscriptions" && !has && !prev.includes("homeShowCustomers")) {
        return prev;
      }
      if (key === "homeShowCustomers" && has) {
        return prev.filter((k) => k !== "homeShowCustomers" && k !== "homeShowSubscriptions");
      }
      return has ? prev.filter((k) => k !== key) : [...prev, key];
    });
  }

  const visibilitySummary =
    visibleOnHome.length === 0
      ? "None selected"
      : visibleOnHome.length === HOME_VISIBILITY_OPTIONS.length
        ? "All shown on Home"
        : HOME_VISIBILITY_OPTIONS.filter((o) => visibleOnHome.includes(o.key))
            .map((o) => o.label)
            .join(", ");

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setMessage(null);

    startTransition(async () => {
      try {
        await saveFeatureSettings(formData);
        setMessage({ type: "success", text: "Features saved successfully." });
        router.refresh();
      } catch (err) {
        setMessage({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to save features.",
        });
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full space-y-6 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-6"
    >
      <div>
        <h3 className="font-[family-name:var(--font-display)] text-lg">
          Subscription status colors
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--line)] p-3">
            <Label htmlFor="subscriptionColorExpired">Expired subscription</Label>
            <div className="mt-2 flex items-center gap-3">
              <input
                id="subscriptionColorExpired"
                name="subscriptionColorExpired"
                type="color"
                value={expiredColor}
                onChange={(e) => setExpiredColor(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--ink-muted)]">{expiredColor}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--line)] p-3">
            <Label htmlFor="subscriptionColorNearExpiry">Near expiry subscription</Label>
            <div className="mt-2 flex items-center gap-3">
              <input
                id="subscriptionColorNearExpiry"
                name="subscriptionColorNearExpiry"
                type="color"
                value={nearColor}
                onChange={(e) => setNearColor(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--ink-muted)]">{nearColor}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--line)] p-3">
            <Label htmlFor="subscriptionColorUnsubscribed">Unsubscribed</Label>
            <div className="mt-2 flex items-center gap-3">
              <input
                id="subscriptionColorUnsubscribed"
                name="subscriptionColorUnsubscribed"
                type="color"
                value={unsubColor}
                onChange={(e) => setUnsubColor(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--ink-muted)]">{unsubColor}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--line)] p-3">
            <Label htmlFor="subscriptionColorSubscribed">Subscribed</Label>
            <div className="mt-2 flex items-center gap-3">
              <input
                id="subscriptionColorSubscribed"
                name="subscriptionColorSubscribed"
                type="color"
                value={subColor}
                onChange={(e) => setSubColor(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--ink-muted)]">{subColor}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-[var(--line)] pt-5">
        <h3 className="font-[family-name:var(--font-display)] text-lg">
          Website &amp; POS features
        </h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="nearExpiryDays">Near expiry threshold (days)</Label>
            <Input
              id="nearExpiryDays"
              name="nearExpiryDays"
              type="number"
              min={1}
              max={90}
              defaultValue={initial.nearExpiryDays}
            />
          </div>

          <div>
            <Label htmlFor="homeDefaultTab">Default Home tab</Label>
            <Select
              id="homeDefaultTab"
              name="homeDefaultTab"
              defaultValue={initial.homeDefaultTab}
            >
              <option value="items">Items</option>
              <option value="subscriptions">Subscriptions</option>
              <option value="services">Services</option>
              <option value="other">Other</option>
            </Select>
          </div>

          <div ref={visibilityRef} className="relative">
            <Label>Show on Home</Label>
            {visibleOnHome.map((key) => (
              <input key={key} type="hidden" name={key} value="on" />
            ))}
            <button
              type="button"
              onClick={() => setVisibilityOpen((v) => !v)}
              aria-expanded={visibilityOpen}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/70 px-3 py-2 text-left text-sm text-[var(--ink)] transition hover:border-[var(--brand)]/50 focus:border-[var(--brand)] focus:outline-none"
            >
              <span className="truncate">{visibilitySummary}</span>
              <IconChevronRight
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150",
                  visibilityOpen ? "-rotate-90" : "rotate-90",
                )}
              />
            </button>

            {visibilityOpen ? (
              <div className="shadow-pop absolute z-30 mt-1.5 w-full rounded-xl border border-[var(--glass-line)] bg-[var(--surface)] p-1.5">
                {HOME_VISIBILITY_OPTIONS.map((opt) => {
                  const checked = visibleOnHome.includes(opt.key);
                  const disabled = opt.key === "homeShowSubscriptions" && !customersChecked;
                  return (
                    <label
                      key={opt.key}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition",
                        disabled
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer hover:bg-[var(--surface-2)]",
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleVisibility(opt.key)}
                          className="h-4 w-4 rounded border-[var(--line)] accent-[var(--brand)]"
                        />
                        <span className="text-[var(--ink)]">{opt.label}</span>
                      </span>
                      {disabled ? (
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          Requires Customers
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {message ? (
        <p
          className={
            message.type === "success"
              ? "rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
              : "rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          }
        >
          {message.text}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Save features"}
      </Button>
    </form>
  );
}
