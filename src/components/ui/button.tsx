import { cn } from "@/lib/format";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";

const styles: Record<Variant, string> = {
  primary:
    "bg-gradient-brand text-white shadow-glow hover:brightness-110 hover:-translate-y-px active:translate-y-0",
  secondary:
    "border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)] hover:border-[var(--brand)]/40 hover:bg-[var(--surface-3)]",
  ghost: "bg-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]",
  danger:
    "bg-gradient-to-br from-[#f43f5e] to-[#e11d48] text-white shadow-[0_10px_30px_-12px_rgba(244,63,94,0.7)] hover:brightness-110",
  outline:
    "border border-[var(--line)] bg-[var(--surface)]/60 text-[var(--ink)] hover:border-[var(--brand)]/50 hover:text-[var(--brand)]",
};

export function Button({
  className,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition duration-200 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
