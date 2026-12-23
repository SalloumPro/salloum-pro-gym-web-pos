"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconChevronRight, IconClose } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/format";

export type ComboboxOption = {
  id: string;
  label: string;
  /** Optional secondary text shown on the right (e.g. price). */
  detail?: string;
  /** Extra text to match against when searching (e.g. SKU, code, barcodes). */
  keywords?: string;
};

export function SearchableCombobox({
  id,
  options,
  value,
  onChange,
  placeholder = "Search or select…",
  emptyText = "No matching items.",
  disabled = false,
}: {
  id?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
}) {
  const selected = useMemo(
    () => options.find((o) => o.id === value) ?? null,
    [options, value],
  );
  const selectedDisplay = selected
    ? selected.detail
      ? `${selected.label} — ${selected.detail}`
      : selected.label
    : "";

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  // When closed, show the selected item's label; when open, show what the user is typing.
  const inputValue = open ? query : selectedDisplay;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      if (o.label.toLowerCase().includes(q)) return true;
      if (o.detail?.toLowerCase().includes(q)) return true;
      if (o.keywords?.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [options, query]);

  const safeActiveIndex =
    filtered.length === 0 ? -1 : Math.min(activeIndex, filtered.length - 1);

  useEffect(() => {
    function onDocMouseDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    const el = listRef.current?.children[safeActiveIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex]);

  function selectOption(opt: ComboboxOption) {
    onChange(opt.id);
    setOpen(false);
    setQuery("");
  }

  function clearSelection() {
    onChange("");
    setQuery("");
    setActiveIndex(0);
    inputRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          value={inputValue}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          className="pr-16"
          onFocus={() => {
            if (!open) {
              setQuery("");
              setActiveIndex(0);
              setOpen(true);
            }
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setActiveIndex(0);
            if (!open) setOpen(true);
            if (next === "" && value) {
              onChange("");
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(0);
              } else if (filtered.length > 0) {
                setActiveIndex((i) => (i + 1) % filtered.length);
              }
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(Math.max(0, filtered.length - 1));
              } else if (filtered.length > 0) {
                setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
              }
            } else if (e.key === "Enter" && open) {
              if (safeActiveIndex >= 0 && filtered[safeActiveIndex]) {
                e.preventDefault();
                selectOption(filtered[safeActiveIndex]);
              }
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              setOpen(false);
              setQuery("");
            }
          }}
        />
        <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
          {value || (open && query) ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear selection"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={clearSelection}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? "Close options" : "Show options"}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (open) {
                setOpen(false);
                setQuery("");
              } else {
                setQuery("");
                setActiveIndex(0);
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <IconChevronRight
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-150",
                open ? "-rotate-90" : "rotate-90",
              )}
            />
          </button>
        </div>
      </div>

      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="shadow-pop absolute z-30 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-[var(--glass-line)] bg-[var(--surface)] p-1"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-[var(--ink-muted)]">{emptyText}</li>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.id === value;
              const isActive = idx === safeActiveIndex;
              return (
                <li key={opt.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
                      isActive
                        ? "bg-[var(--brand-soft)] text-[var(--ink)]"
                        : "text-[var(--ink)] hover:bg-[var(--surface-2)]",
                      isSelected && "font-semibold text-[var(--brand)]",
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {opt.detail ? (
                      <span className="shrink-0 tabular-nums text-xs text-[var(--ink-muted)]">
                        {opt.detail}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
