"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { USER_PERMISSION_OPTIONS, type PermissionCode } from "@/lib/permissions";
import { cn } from "@/lib/format";

export function PermissionsCombobox({
  name = "permissions",
  defaultSelected = [],
  options = USER_PERMISSION_OPTIONS,
  disabled = false,
}: {
  name?: string;
  defaultSelected?: PermissionCode[];
  options?: { code: PermissionCode; label: string }[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const allowedSet = useMemo(() => new Set(options.map((o) => o.code)), [options]);
  const [selected, setSelected] = useState<PermissionCode[]>(() =>
    defaultSelected.filter((code) => allowedSet.has(code)),
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [query, options]);

  function toggle(code: PermissionCode) {
    if (disabled) return;
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  function selectAll() {
    if (disabled) return;
    setSelected(options.map((o) => o.code));
  }

  function clearAll() {
    if (disabled) return;
    setSelected([]);
  }

  const summary =
    selected.length === 0
      ? "Select permissions..."
      : options.length > 0 && selected.length === options.length
        ? "All permissions selected"
        : selected.length <= 2
          ? options
              .filter((o) => selected.includes(o.code))
              .map((o) => o.label)
              .join(", ")
          : `${selected.length} permissions selected`;

  return (
    <div ref={containerRef} className="relative">
      {selected.map((code) => (
        <input key={code} type="hidden" name={name} value={code} />
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        aria-expanded={!disabled && open}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-left text-sm transition focus:border-[var(--brand)] focus:outline-none",
          selected.length === 0 ? "text-[var(--ink-faint)]" : "text-[var(--ink)]",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <span className="truncate">{summary}</span>
        <span className={cn("shrink-0 text-xs text-[var(--ink-muted)] transition-transform", !disabled && open && "rotate-180")}>
          ▾
        </span>
      </button>

      {!disabled && open ? (
        <div className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-lg">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter permissions..."
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:border-[var(--brand)] focus:outline-none"
          />

          <div className="mt-1.5 flex items-center justify-between border-b border-[var(--line)] px-1 pb-1.5 text-xs">
            <button
              type="button"
              onClick={selectAll}
              className="font-medium text-[var(--brand)] hover:underline"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] hover:underline"
            >
              Clear
            </button>
          </div>

          <div className="mt-1 max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-[var(--ink-faint)]">
                No matching permissions
              </p>
            ) : (
              filtered.map((opt) => {
                const checked = selected.includes(opt.code);
                return (
                  <label
                    key={opt.code}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition",
                      checked
                        ? "bg-[var(--brand)]/10 text-[var(--ink)]"
                        : "text-[var(--ink)] hover:bg-[var(--surface-muted)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(opt.code)}
                      className="h-4 w-4 rounded border-[var(--line)] accent-[var(--brand)]"
                    />
                    <span className="truncate">{opt.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
