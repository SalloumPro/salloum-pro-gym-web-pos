"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "@/components/icons";
import { cn } from "@/lib/format";

const DialogContext = createContext<{ close: () => void } | null>(null);

/** Lets content rendered inside a Modal close it (e.g. after a successful save). */
export function useDialog() {
  return useContext(DialogContext);
}

const sizes = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
} as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  size?: keyof typeof sizes;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const contextValue = useMemo(() => ({ close: () => onCloseRef.current() }), []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previouslyFocused = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        "input:not([type=hidden]):not([disabled]), select, textarea, button[data-autofocus]",
      );
      first?.focus();
    });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <DialogContext.Provider value={contextValue}>
      <div className="no-print fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4">
        <button
          type="button"
          aria-label="Close dialog"
          className="absolute inset-0 bg-[#020410]/60 backdrop-blur-sm"
          onClick={onClose}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          className={cn(
            "animate-rise shadow-pop relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--glass-line)] bg-[var(--surface)] sm:rounded-2xl",
            sizes[size],
          )}
        >
          <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-brand" aria-hidden />
          <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
            <div className="min-w-0">
              <h3 className="font-[family-name:var(--font-display)] text-base font-semibold tracking-tight">
                {title}
              </h3>
              {description ? (
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface-2)]/40 px-5 py-3">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </DialogContext.Provider>,
    document.body,
  );
}
