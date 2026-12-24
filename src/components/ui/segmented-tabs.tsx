"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/format";

/**
 * Connected tab bar with a sliding highlight behind the active tab.
 * Tabs with an icon show the icon only on mobile and icon + label from `sm` up.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
  ariaLabel,
}: {
  tabs: readonly (readonly [T, string, ReactNode?])[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const index = Math.max(
    0,
    tabs.findIndex(([id]) => id === value),
  );
  const width = 100 / Math.max(tabs.length, 1);

  return (
    <div
      className={cn(
        "w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/70 p-1",
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="relative grid"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden
          className="bg-gradient-brand shadow-glow absolute inset-y-0 rounded-lg transition-[left] duration-300 ease-out"
          style={{ left: `${index * width}%`, width: `${width}%` }}
        />
        {tabs.map(([id, label, icon]) => {
          const active = id === value;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              title={icon ? label : undefined}
              onClick={() => onChange(id)}
              className={cn(
                "relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold transition-colors",
                active ? "text-white" : "text-[var(--ink-muted)] hover:text-[var(--ink)]",
              )}
            >
              {icon ? (
                <>
                  <span aria-hidden className="inline-flex shrink-0 [&>svg]:h-5 [&>svg]:w-5 sm:[&>svg]:h-4 sm:[&>svg]:w-4">
                    {icon}
                  </span>
                  <span className="truncate max-sm:sr-only">{label}</span>
                </>
              ) : (
                <span className="truncate">{label}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
