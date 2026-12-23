"use client";

import { useState, type ReactNode } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/format";

export type DetailField = { label: string; value: ReactNode; wide?: boolean };

/** Read-only details panel whose edit form opens in a pop-up. */
export function DetailsCard({
  title,
  fields,
  editTitle,
  editDescription,
  editSize = "md",
  footnote,
  children,
  className,
}: {
  title: string;
  fields: DetailField[];
  editTitle: string;
  editDescription?: string;
  editSize?: "sm" | "md" | "lg" | "xl";
  footnote?: ReactNode;
  /** The edit form; it can call `useDialog()?.close()` after saving. */
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <aside
      className={cn(
        "h-fit rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-[family-name:var(--font-display)] text-base font-semibold">{title}</h3>
        <Button type="button" variant="secondary" className="!min-h-8 px-3 text-xs" onClick={() => setOpen(true)}>
          Edit
        </Button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {fields.map((f) => (
          <div key={f.label} className={cn("min-w-0", f.wide && "col-span-2")}>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-faint)]">
              {f.label}
            </dt>
            <dd className="mt-0.5 break-words text-sm text-[var(--ink)]">
              {f.value === null || f.value === undefined || f.value === "" ? "—" : f.value}
            </dd>
          </div>
        ))}
      </dl>
      {footnote ? <p className="mt-3 text-xs text-[var(--ink-muted)]">{footnote}</p> : null}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editTitle}
        description={editDescription}
        size={editSize}
      >
        {children}
      </Modal>
    </aside>
  );
}
