"use client";

import { cn } from "@/lib/format";
import { forwardRef, type InputHTMLAttributes, type MouseEvent } from "react";
import { DateInput } from "./date-input";

const PICKER_TYPES = new Set(["datetime-local", "time", "month", "week"]);

function openNativePicker(e: MouseEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  if (el.disabled || el.readOnly || typeof el.showPicker !== "function") return;
  try {
    el.showPicker();
  } catch {
    // Some browsers block showPicker outside trusted gestures; native behavior still applies.
  }
}

const fieldBase =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 px-3.5 py-2 text-base text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-faint)] hover:border-[var(--brand)]/30 focus:border-[var(--brand)] focus:bg-[var(--surface)] focus:ring-4 focus:ring-[var(--brand-soft)] disabled:opacity-60 sm:text-sm";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, type, onClick, ...props }, ref) {
    if (type === "date") {
      return (
        <DateInput
          ref={ref}
          className={className}
          fieldBaseClass={fieldBase}
          onClick={onClick}
          {...props}
        />
      );
    }
    const isPicker = type != null && PICKER_TYPES.has(type);
    return (
      <input
        ref={ref}
        type={type}
        className={cn(fieldBase, "min-h-10", isPicker && "cursor-pointer", className)}
        onClick={(e) => {
          if (isPicker) openNativePicker(e);
          onClick?.(e);
        }}
        {...props}
      />
    );
  },
);

export function TextArea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(fieldBase, "min-h-10 cursor-pointer", className)} {...props}>
      {children}
    </select>
  );
}

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]",
        className,
      )}
      {...props}
    />
  );
}
