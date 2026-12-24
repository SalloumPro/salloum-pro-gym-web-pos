"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type SVGProps,
} from "react";
import {
  IconArrowRight,
  IconBox,
  IconBuilding,
  IconCalendarCheck,
  IconDumbbell,
  IconHome,
  IconMoon,
  IconPulse,
  IconReport,
  IconSearch,
  IconSettings,
  IconUsers,
  IconWallet,
} from "@/components/icons";
import { toggleTheme } from "@/components/theme-toggle";
import { cn } from "@/lib/format";
import { PERMISSIONS, type PermissionCode } from "@/lib/permissions";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

type Command = {
  id: string;
  label: string;
  group: string;
  icon: Icon;
  keywords?: string;
  href?: string;
  run?: () => void;
  permission?: PermissionCode;
};

const P = PERMISSIONS;

const BASE_COMMANDS: Command[] = [
  { id: "home", label: "Home · Point of sale", group: "Navigate", icon: IconHome, href: "/app/home", keywords: "pos cart sell checkout" },
  { id: "customers", label: "Customers", group: "Navigate", icon: IconUsers, href: "/app/customers", keywords: "members clients", permission: P.customersData },
  { id: "subscriptions", label: "Subscriptions", group: "Navigate", icon: IconPulse, href: "/app/subscriptions", keywords: "plans memberships", permission: P.subscriptionsData },
  { id: "attendance", label: "Attendance Sheet", group: "Navigate", icon: IconCalendarCheck, href: "/app/attendance", keywords: "check in sessions visits", permission: P.attendanceData },
  { id: "items", label: "Items", group: "Navigate", icon: IconBox, href: "/app/items", keywords: "products stock inventory", permission: P.itemsData },
  { id: "services", label: "Services", group: "Navigate", icon: IconDumbbell, href: "/app/services", keywords: "classes training", permission: P.servicesData },
  { id: "acc-receipts", label: "Accounting · Receipts", group: "Navigate", icon: IconWallet, href: "/app/accounting?tab=receipts", keywords: "sales invoices", permission: P.receiptsData },
  { id: "acc-purchases", label: "Accounting · Purchases", group: "Navigate", icon: IconWallet, href: "/app/accounting/purchases", keywords: "buy supplier", permission: P.addPurchases },
  { id: "acc-suppliers", label: "Accounting · Suppliers", group: "Navigate", icon: IconWallet, href: "/app/accounting?tab=suppliers", keywords: "vendors", permission: P.suppliersData },
  { id: "acc-cash", label: "Accounting · Cash drawer", group: "Navigate", icon: IconWallet, href: "/app/accounting?tab=cashdrawer", keywords: "cash money", permission: P.cashDrawer },
  { id: "set-profile", label: "Settings · Profile", group: "Navigate", icon: IconSettings, href: "/app/settings?tab=store", keywords: "club business currency", permission: P.settings },
  { id: "set-features", label: "Settings · Features", group: "Navigate", icon: IconSettings, href: "/app/settings?tab=features", keywords: "colors options", permission: P.settings },
  { id: "set-users", label: "Settings · Users", group: "Navigate", icon: IconSettings, href: "/app/settings?tab=users", keywords: "staff permissions", permission: P.settings },
  { id: "rep-customers", label: "Customers report", group: "Reports", icon: IconReport, href: "/app/customers/reports", permission: P.customersData },
  { id: "rep-subscriptions", label: "Subscriptions report", group: "Reports", icon: IconReport, href: "/app/subscriptions/reports", permission: P.subscriptionsData },
  { id: "rep-items", label: "Items report", group: "Reports", icon: IconReport, href: "/app/items/reports", permission: P.itemsData },
  { id: "rep-services", label: "Services report", group: "Reports", icon: IconReport, href: "/app/services/reports", permission: P.servicesData },
  { id: "rep-accounting", label: "Accounting report", group: "Reports", icon: IconReport, href: "/app/accounting/reports", permission: P.receiptsData },
  { id: "theme", label: "Toggle light / dark theme", group: "Preferences", icon: IconMoon, run: toggleTheme, keywords: "dark light mode appearance" },
];

const SEARCH_TARGETS = [
  { id: "q-customers", label: "customers", href: "/app/customers", icon: IconUsers, permission: P.customersData },
  { id: "q-items", label: "items", href: "/app/items", icon: IconBox, permission: P.itemsData },
  { id: "q-services", label: "services", href: "/app/services", icon: IconDumbbell, permission: P.servicesData },
  { id: "q-subscriptions", label: "subscriptions", href: "/app/subscriptions", icon: IconPulse, permission: P.subscriptionsData },
] as const;

const PaletteContext = createContext<{ open: () => void } | null>(null);

export function useCommandPalette() {
  return useContext(PaletteContext);
}

export function CommandPaletteProvider({
  isPlatform,
  permissions,
  children,
}: {
  isPlatform: boolean;
  permissions: PermissionCode[];
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => setIsOpen(true), []);
  const value = useMemo(() => ({ open }), [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <PaletteContext.Provider value={value}>
      {children}
      {isOpen ? (
        <CommandPaletteDialog
          isPlatform={isPlatform}
          permissions={permissions}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </PaletteContext.Provider>
  );
}

function CommandPaletteDialog({
  isPlatform,
  permissions,
  onClose,
}: {
  isPlatform: boolean;
  permissions: PermissionCode[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const commands = useMemo(() => {
    const allowed = (code?: PermissionCode) => !code || permissions.includes(code);
    const permitted = BASE_COMMANDS.filter((c) => allowed(c.permission));
    const all: Command[] = isPlatform
      ? [
          ...permitted,
          {
            id: "platform",
            label: "Tenant accounts",
            group: "Navigate",
            icon: IconBuilding,
            href: "/platform/accounts",
          } satisfies Command,
        ]
      : permitted;

    const q = query.trim().toLowerCase();
    if (!q) return all;

    const terms = q.split(/\s+/);
    const matches = all.filter((c) => {
      const hay = `${c.label} ${c.group} ${c.keywords ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });

    const searches: Command[] = SEARCH_TARGETS.filter((t) => allowed(t.permission)).map((t) => ({
      id: t.id,
      label: `Search ${t.label} for “${query.trim()}”`,
      group: "Search",
      icon: t.icon,
      href: `${t.href}?q=${encodeURIComponent(query.trim())}`,
    }));

    return [...matches, ...searches];
  }, [isPlatform, permissions, query]);

  const activeIndex = Math.min(index, Math.max(commands.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function execute(cmd: Command | undefined) {
    if (!cmd) return;
    onClose();
    if (cmd.run) cmd.run();
    else if (cmd.href) router.push(cmd.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((activeIndex + 1) % Math.max(commands.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((activeIndex - 1 + commands.length) % Math.max(commands.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(commands[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[12vh] no-print">
      <button
        type="button"
        aria-label="Close search"
        className="absolute inset-0 bg-[#020410]/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search"
        onKeyDown={onKeyDown}
        className="animate-rise shadow-pop relative bg-[var(--surface)]/95 backdrop-blur-xl w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--glass-line)]"
      >
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4">
          <IconSearch className="h-5 w-5 shrink-0 text-[var(--brand)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder="Search pages, reports, or type a name…"
            className="h-14 w-full bg-transparent text-base text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
          />
          <kbd className="hidden rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-faint)] sm:inline">
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          {commands.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-[var(--ink-muted)]">No matches.</p>
          ) : (
            commands.map((cmd, i) => {
              const showGroup = cmd.group !== lastGroup;
              lastGroup = cmd.group;
              const Icon = cmd.icon;
              const active = i === activeIndex;
              return (
                <div key={cmd.id}>
                  {showGroup ? (
                    <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--ink-faint)]">
                      {cmd.group}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    data-index={i}
                    onMouseMove={() => setIndex(i)}
                    onClick={() => execute(cmd)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition",
                      active
                        ? "bg-[var(--brand-soft)] text-[var(--ink)]"
                        : "text-[var(--ink-muted)]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        active
                          ? "border-transparent bg-gradient-brand text-white shadow-glow"
                          : "border-[var(--line)] bg-[var(--surface-2)]",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1 truncate">{cmd.label}</span>
                    {active ? <IconArrowRight className="h-4 w-4 text-[var(--brand)]" /> : null}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-[var(--line)] px-4 py-2.5 text-[11px] text-[var(--ink-faint)]">
          <span>
            <kbd className="font-semibold">↑↓</kbd> navigate
          </span>
          <span>
            <kbd className="font-semibold">Enter</kbd> open
          </span>
          <span className="ml-auto">
            <kbd className="font-semibold">Ctrl K</kbd> toggle
          </span>
        </div>
      </div>
    </div>
  );
}
