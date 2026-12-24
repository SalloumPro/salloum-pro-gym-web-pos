"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useState, type ComponentType, type SVGProps } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppHeaderProvider, useAppHeader } from "@/components/app-header-context";
import { CommandPaletteProvider, useCommandPalette } from "@/components/command-palette";
import { HEADER_ACTIONS_SLOT_ID } from "@/components/page-header";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  IconBox,
  IconBuilding,
  IconCalendarCheck,
  IconChevronRight,
  IconDumbbell,
  IconHome,
  IconMenu,
  IconPulse,
  IconSearch,
  IconSettings,
  IconSidebar,
  IconUsers,
  IconWallet,
} from "@/components/icons";
import { cn } from "@/lib/format";
import { PERMISSIONS, type PermissionCode } from "@/lib/permissions";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const nav: { href: string; label: string; icon: Icon; permission?: PermissionCode }[] = [
  { href: "/app/home", label: "Home", icon: IconHome },
  { href: "/app/customers", label: "Customers", icon: IconUsers, permission: PERMISSIONS.customersData },
  { href: "/app/subscriptions", label: "Subscriptions", icon: IconPulse, permission: PERMISSIONS.subscriptionsData },
  { href: "/app/attendance", label: "Attendance Sheet", icon: IconCalendarCheck, permission: PERMISSIONS.attendanceData },
  { href: "/app/items", label: "Items", icon: IconBox, permission: PERMISSIONS.itemsData },
  { href: "/app/services", label: "Services", icon: IconDumbbell, permission: PERMISSIONS.servicesData },
  { href: "/app/accounting", label: "Accounting", icon: IconWallet },
  { href: "/app/settings", label: "Settings", icon: IconSettings, permission: PERMISSIONS.settings },
];

type SubNavItem = { id: string; label: string; href: string; permission?: PermissionCode };

const accountingSubNav: SubNavItem[] = [
  { id: "receipts", label: "Receipts", href: "/app/accounting?tab=receipts", permission: PERMISSIONS.receiptsData },
  { id: "purchases", label: "Purchases", href: "/app/accounting/purchases", permission: PERMISSIONS.addPurchases },
  { id: "suppliers", label: "Suppliers", href: "/app/accounting?tab=suppliers", permission: PERMISSIONS.suppliersData },
  { id: "cashdrawer", label: "Cash drawer", href: "/app/accounting?tab=cashdrawer", permission: PERMISSIONS.cashDrawer },
];

const settingsSubNav: SubNavItem[] = [
  { id: "store", label: "Profile", href: "/app/settings?tab=store" },
  { id: "features", label: "Features", href: "/app/settings?tab=features" },
  { id: "users", label: "Users", href: "/app/settings?tab=users" },
];

function fallbackTitle(pathname: string) {
  if (pathname.startsWith("/app/customers/reports")) return "Customers report";
  if (pathname.startsWith("/app/customers/")) return "Customer";
  if (pathname.startsWith("/app/customers")) return "Customers";
  if (pathname.startsWith("/app/subscriptions/reports")) return "Subscriptions report";
  if (pathname.startsWith("/app/subscriptions")) return "Subscriptions";
  if (pathname.startsWith("/app/attendance")) return "Attendance Sheet";
  if (pathname.startsWith("/app/items/reports")) return "Items report";
  if (pathname.startsWith("/app/items")) return "Items";
  if (pathname.startsWith("/app/services/reports")) return "Services report";
  if (pathname.startsWith("/app/services")) return "Services";
  if (pathname.startsWith("/app/accounting")) return "Accounting";
  if (pathname.startsWith("/app/settings")) return "Settings";
  if (pathname.startsWith("/app/home")) return "Home";
  return "Salloum Pro Gym POS";
}

function isDesktopCollapsed() {
  return (
    document.documentElement.getAttribute("data-sidebar") === "collapsed" &&
    window.matchMedia("(min-width: 1024px)").matches
  );
}

function toggleSidebarCollapsed() {
  const root = document.documentElement;
  const collapsed = root.getAttribute("data-sidebar") === "collapsed";
  if (collapsed) root.removeAttribute("data-sidebar");
  else root.setAttribute("data-sidebar", "collapsed");
  try {
    localStorage.setItem("sidebar", collapsed ? "expanded" : "collapsed");
  } catch {}
}

const itemBase =
  "group/nav relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition lg:collapsed:justify-center lg:collapsed:px-0";
const itemActive =
  "bg-gradient-brand font-semibold text-white shadow-glow";
const itemIdle =
  "text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]";

function NavGroup({
  pathname,
  basePath,
  label,
  icon: Icon,
  items,
  resolveActive,
  onNavigate,
}: {
  pathname: string;
  basePath: string;
  label: string;
  icon: Icon;
  items: SubNavItem[];
  resolveActive: (pathname: string, tab: string | null) => string | null;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inGroup = pathname.startsWith(basePath);
  const [expanded, setExpanded] = useState(inGroup);
  const [prevInGroup, setPrevInGroup] = useState(inGroup);

  if (inGroup !== prevInGroup) {
    setPrevInGroup(inGroup);
    if (inGroup) setExpanded(true);
  }

  const activeTab = inGroup ? resolveActive(pathname, searchParams.get("tab")) : null;

  return (
    <div>
      <button
        type="button"
        title={label}
        onClick={() => {
          if (isDesktopCollapsed()) {
            router.push(items[0].href);
            return;
          }
          setExpanded((prev) => !prev);
        }}
        aria-expanded={expanded}
        className={cn(itemBase, inGroup ? itemActive : itemIdle)}
      >
        <Icon className="h-5 w-5 shrink-0" />
        <span className="flex-1 truncate lg:collapsed:hidden">{label}</span>
        <IconChevronRight
          className={cn(
            "h-4 w-4 shrink-0 opacity-70 transition-transform lg:collapsed:hidden",
            expanded && "rotate-90",
          )}
        />
      </button>

      {expanded ? (
        <div className="relative mt-1 space-y-0.5 pl-9 lg:collapsed:hidden">
          <span className="absolute bottom-2 left-[1.35rem] top-1 w-px bg-[var(--line)]" aria-hidden />
          {items.map((sub) => {
            const subActive = activeTab === sub.id;
            return (
              <Link
                key={sub.id}
                href={sub.href}
                onClick={onNavigate}
                className={cn(
                  "relative block rounded-lg px-3 py-2 text-sm transition",
                  subActive
                    ? "bg-[var(--brand-soft)] font-semibold text-[var(--brand)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]",
                )}
              >
                {subActive ? (
                  <span
                    className="absolute -left-[0.95rem] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent)]"
                    aria-hidden
                  />
                ) : null}
                {sub.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function NavLinks({
  pathname,
  isPlatform,
  permissions,
  onNavigate,
}: {
  pathname: string;
  isPlatform: boolean;
  permissions: PermissionCode[];
  onNavigate?: () => void;
}) {
  const allowed = (code?: PermissionCode) => !code || permissions.includes(code);
  const accountingItems = accountingSubNav.filter((sub) => allowed(sub.permission));

  return (
    <>
      <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-faint)] lg:collapsed:hidden">
        Workspace
      </p>
      {nav.filter((item) => allowed(item.permission)).map((item) => {
        if (item.href === "/app/accounting") {
          if (accountingItems.length === 0) return null;
          return (
            <Suspense key={item.href} fallback={null}>
              <NavGroup
                pathname={pathname}
                basePath="/app/accounting"
                label={item.label}
                icon={item.icon}
                items={accountingItems}
                onNavigate={onNavigate}
                resolveActive={(p, tab) => {
                  if (p.startsWith("/app/accounting/receipts")) return "receipts";
                  if (p.startsWith("/app/accounting/purchases")) return "purchases";
                  if (p.startsWith("/app/accounting/suppliers")) return "suppliers";
                  if (p === "/app/accounting") return tab || accountingItems[0].id;
                  return null;
                }}
              />
            </Suspense>
          );
        }
        if (item.href === "/app/settings") {
          return (
            <Suspense key={item.href} fallback={null}>
              <NavGroup
                pathname={pathname}
                basePath="/app/settings"
                label={item.label}
                icon={item.icon}
                items={settingsSubNav}
                onNavigate={onNavigate}
                resolveActive={(p, tab) => (p === "/app/settings" ? tab || "store" : null)}
              />
            </Suspense>
          );
        }
        const active = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.label}
            onClick={onNavigate}
            className={cn(itemBase, active ? itemActive : itemIdle)}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="truncate lg:collapsed:hidden">{item.label}</span>
          </Link>
        );
      })}
      {isPlatform && (
        <>
          <p className="px-3 pb-2 pt-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-faint)] lg:collapsed:hidden">
            Platform
          </p>
          <Link
            href="/platform/accounts"
            title="Tenant accounts"
            onClick={onNavigate}
            className={cn(
              itemBase,
              "lg:collapsed:mt-4",
              pathname.startsWith("/platform") ? itemActive : itemIdle,
            )}
          >
            <IconBuilding className="h-5 w-5 shrink-0" />
            <span className="truncate lg:collapsed:hidden">Tenant Accounts</span>
          </Link>
        </>
      )}
    </>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "U";
}

function SidebarPanel({
  accountName,
  displayName,
  isPlatform,
  permissions,
  pathname,
  onNavigate,
  signOutSlot,
  className,
}: {
  accountName: string;
  displayName: string;
  isPlatform: boolean;
  permissions: PermissionCode[];
  pathname: string;
  onNavigate?: () => void;
  signOutSlot?: React.ReactNode;
  className?: string;
}) {
  const palette = useCommandPalette();

  return (
    <aside
      className={cn(
        "glass flex h-full w-full flex-col border-r border-[var(--glass-line)] text-[var(--ink)]",
        className,
      )}
    >
      <div className="flex items-center gap-3 px-4 pb-4 pt-5 lg:collapsed:justify-center lg:collapsed:px-2">
        <div className="relative shrink-0">
          <div className="absolute -inset-1 rounded-2xl bg-gradient-brand opacity-60 blur-md" aria-hidden />
          <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 ring-1 ring-white/40">
            <Image
              src="/brand/salloum-pro-icon.png"
              alt="Salloum PRO"
              width={64}
              height={64}
              className="h-full w-full object-contain"
            />
          </div>
        </div>
        <div className="min-w-0 lg:collapsed:hidden">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold leading-tight tracking-tight">
            Salloum <span className="text-gradient">PRO</span>
          </p>
          <p className="truncate text-xs text-[var(--ink-muted)]">{accountName}</p>
        </div>
      </div>

      <div className="px-3 pb-2 lg:collapsed:px-2">
        <button
          type="button"
          title="Search (Ctrl K)"
          onClick={() => {
            onNavigate?.();
            palette?.open();
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)]/60 px-3 py-2 text-sm text-[var(--ink-faint)] transition hover:border-[var(--brand)]/50 hover:text-[var(--ink)] lg:collapsed:justify-center lg:collapsed:px-0"
        >
          <IconSearch className="h-4 w-4 shrink-0" />
          <span className="flex-1 text-left lg:collapsed:hidden">Quick search</span>
          <kbd className="rounded-md border border-[var(--line)] px-1.5 text-[10px] font-semibold lg:collapsed:hidden">
            Ctrl K
          </kbd>
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-3 lg:collapsed:px-2">
        <NavLinks
          pathname={pathname}
          isPlatform={isPlatform}
          permissions={permissions}
          onNavigate={onNavigate}
        />
      </nav>

      <div className="border-t border-[var(--glass-line)] p-3 lg:collapsed:px-2">
        <div className="flex items-center gap-3 rounded-xl bg-[var(--surface-2)]/60 p-2 lg:collapsed:justify-center lg:collapsed:bg-transparent lg:collapsed:p-0">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-brand text-xs font-bold text-white"
            title={displayName}
          >
            {initials(displayName)}
          </div>
          <div className="min-w-0 flex-1 lg:collapsed:hidden">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)] shadow-[0_0_8px_var(--success)]" />
              Online
            </p>
          </div>
        </div>
        {signOutSlot}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          className="mt-2 hidden w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs text-[var(--ink-faint)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)] lg:flex"
          title="Collapse or expand sidebar"
        >
          <IconSidebar className="h-4 w-4" />
          <span className="lg:collapsed:hidden">Collapse</span>
        </button>
      </div>
    </aside>
  );
}

function AppTopHeader({
  menuOpen,
  onOpenMenu,
  isPlatform,
}: {
  menuOpen: boolean;
  onOpenMenu: () => void;
  isPlatform: boolean;
}) {
  const pathname = usePathname();
  const { title, description } = useAppHeader();
  const heading = title || fallbackTitle(pathname);
  const palette = useCommandPalette();

  return (
    <header className="glass sticky top-0 z-40 border-b border-[var(--glass-line)] no-print">
      <div className="flex items-start gap-3 px-3 py-3 sm:items-center sm:gap-4 sm:px-5 lg:px-7">
        <button
          type="button"
          className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)]/70 text-[var(--ink)] lg:hidden"
          aria-label="Open navigation"
          aria-expanded={menuOpen}
          onClick={onOpenMenu}
        >
          <IconMenu className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 break-words font-[family-name:var(--font-display)] text-lg font-semibold leading-tight tracking-tight text-[var(--ink)] sm:truncate sm:text-2xl">
            {heading}
          </h2>
          {description ? (
            <p className="mt-0.5 line-clamp-1 text-sm text-[var(--ink-muted)] sm:line-clamp-2">
              {description}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <div id={HEADER_ACTIONS_SLOT_ID} className="contents" />
          <button
            type="button"
            onClick={() => palette?.open()}
            aria-label="Quick search"
            title="Quick search (Ctrl K)"
            className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)]/70 text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:text-[var(--brand)] sm:inline-flex"
          >
            <IconSearch className="h-5 w-5" />
          </button>
          <ThemeToggle />
          <NotificationBell canPush={isPlatform} />
        </div>
      </div>
    </header>
  );
}

function AppShellInner({
  accountName,
  displayName,
  isPlatform,
  permissions,
  signOutSlot,
  children,
}: {
  accountName: string;
  displayName: string;
  isPlatform: boolean;
  permissions: PermissionCode[];
  signOutSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-dvh w-full">
      <div className="hidden w-[256px] shrink-0 transition-[width] duration-300 ease-out lg:block lg:collapsed:w-[80px] xl:w-[272px]">
        <div className="sticky top-0 h-dvh">
          <SidebarPanel
            accountName={accountName}
            displayName={displayName}
            isPlatform={isPlatform}
            permissions={permissions}
            pathname={pathname}
            signOutSlot={signOutSlot}
          />
        </div>
      </div>

      <div
        className={cn(
          "fixed inset-0 z-50 lg:hidden",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
        aria-hidden={!open}
      >
        <button
          type="button"
          className={cn(
            "absolute inset-0 bg-[#020410]/60 backdrop-blur-sm transition-opacity",
            open ? "opacity-100" : "opacity-0",
          )}
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 flex w-[min(292px,86vw)] max-w-full transform bg-[var(--background)] transition-transform duration-300 ease-out",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <SidebarPanel
            accountName={accountName}
            displayName={displayName}
            isPlatform={isPlatform}
            permissions={permissions}
            pathname={pathname}
            onNavigate={() => setOpen(false)}
            signOutSlot={signOutSlot}
            className="shadow-pop"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopHeader
          menuOpen={open}
          onOpenMenu={() => setOpen(true)}
          isPlatform={isPlatform}
        />
        <main key={pathname} className="animate-rise w-full flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-7">
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppSidebar({
  accountName,
  displayName,
  isPlatform,
  permissions,
  signOutSlot,
  children,
}: {
  accountName: string;
  displayName: string;
  isPlatform: boolean;
  /** Permission codes granted to the signed-in user (all codes for admins). */
  permissions: PermissionCode[];
  signOutSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <AppHeaderProvider>
      <CommandPaletteProvider isPlatform={isPlatform} permissions={permissions}>
        <AppShellInner
          accountName={accountName}
          displayName={displayName}
          isPlatform={isPlatform}
          permissions={permissions}
          signOutSlot={signOutSlot}
        >
          {children}
        </AppShellInner>
      </CommandPaletteProvider>
    </AppHeaderProvider>
  );
}
