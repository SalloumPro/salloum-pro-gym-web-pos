"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useOptionalAppHeaderSetter } from "@/components/app-header-context";
import { IconMore } from "@/components/icons";
import { cn } from "@/lib/format";

export const HEADER_ACTIONS_SLOT_ID = "app-header-actions";

const CONTROL_SELECTOR = "a[href], button";

/**
 * On mobile, two or more actions collapse behind a single "more" button.
 * Actions stay mounted while the menu is closed so their dialogs keep state.
 */
function HeaderActions({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [controlCount, setControlCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measure = () => {
      const controls = Array.from(panel.querySelectorAll(CONTROL_SELECTOR)).filter(
        (el) => !el.parentElement?.closest(CONTROL_SELECTOR),
      );
      setControlCount(controls.length);
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(panel, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const collapsed = controlCount > 1;

  return (
    <div ref={rootRef} className="relative flex items-center">
      {collapsed ? (
        <button
          type="button"
          aria-label="More actions"
          title="More actions"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)]/70 text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:text-[var(--brand)] sm:hidden",
            open && "border-[var(--brand)]/50 text-[var(--brand)]",
          )}
        >
          <IconMore className="h-5 w-5" />
        </button>
      ) : null}
      <div
        ref={panelRef}
        data-header-menu={collapsed ? "" : undefined}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(CONTROL_SELECTOR)) setOpen(false);
        }}
        className={cn(
          "flex flex-wrap items-center justify-end gap-2",
          collapsed &&
            "max-sm:absolute max-sm:right-0 max-sm:top-full max-sm:z-50 max-sm:mt-2 max-sm:w-56 max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch max-sm:rounded-xl max-sm:border max-sm:border-[var(--line)] max-sm:bg-[var(--surface)] max-sm:p-2 max-sm:shadow-[var(--shadow-pop)]",
          collapsed && !open && "max-sm:hidden",
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  const setter = useOptionalAppHeaderSetter();
  const setHeader = setter?.setHeader;
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!setHeader) return;
    setHeader({ title, description });
  }, [setHeader, title, description]);

  useLayoutEffect(() => {
    if (!setter) return;
    setActionsSlot(document.getElementById(HEADER_ACTIONS_SLOT_ID));
  }, [setter]);

  if (!setter) {
    return (
      <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h2 className="break-words font-[family-name:var(--font-display)] text-2xl tracking-tight text-[var(--ink)] sm:text-3xl">
            {title}
          </h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    );
  }

  if (!actions || !actionsSlot) return null;

  return createPortal(<HeaderActions>{actions}</HeaderActions>, actionsSlot);
}
