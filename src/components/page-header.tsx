"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOptionalAppHeaderSetter } from "@/components/app-header-context";

export const HEADER_ACTIONS_SLOT_ID = "app-header-actions";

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

  return createPortal(
    <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>,
    actionsSlot,
  );
}
