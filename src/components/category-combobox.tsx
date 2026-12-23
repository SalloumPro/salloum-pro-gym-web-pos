"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/format";

export function CategoryCombobox({
  id = "category",
  name = "category",
  categories,
  defaultValue = "",
  placeholder = "Type or select category…",
}: {
  id?: string;
  name?: string;
  categories: string[];
  defaultValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((category) => category.toLowerCase().includes(q));
  }, [categories, value]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <Input
        id={id}
        name={name}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
      />

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] py-1 shadow-md"
        >
          {categories.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[var(--ink-muted)]">
              No categories yet — type a new name
            </li>
          ) : filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[var(--ink-muted)]">
              No matches — “{value.trim()}” will be added as a new category
            </li>
          ) : (
            filtered.map((category) => (
              <li key={category} role="option">
                <button
                  type="button"
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]",
                    category === value && "bg-[var(--surface-2)] font-medium",
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setValue(category);
                    setOpen(false);
                  }}
                >
                  {category}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
