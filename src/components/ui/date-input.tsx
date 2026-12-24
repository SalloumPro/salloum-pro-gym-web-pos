"use client";

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react";
import { cn } from "@/lib/format";

function isoToDisplay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function displayToIso(display: string): string | null {
  const trimmed = display.trim();
  if (!trimmed) return "";
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1000 || year > 9999) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const DateInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { fieldBaseClass: string }
>(function DateInput(
  {
    className,
    fieldBaseClass,
    name,
    id,
    value,
    defaultValue,
    onChange,
    onBlur,
    min,
    max,
    required,
    disabled,
    placeholder,
    "aria-label": ariaLabel,
    ...rest
  },
  ref,
) {
  const isControlled = value !== undefined;
  const initialIso = String(isControlled ? value ?? "" : defaultValue ?? "");
  const [internalIso, setInternalIso] = useState(initialIso);
  const currentIso = isControlled ? String(value ?? "") : internalIso;

  const [text, setText] = useState(() => isoToDisplay(initialIso));
  const nativePickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(isoToDisplay(currentIso));
  }, [currentIso]);

  function emitChange(nextIso: string) {
    if (!isControlled) {
      setInternalIso(nextIso);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextIso, name: name ?? "" },
        currentTarget: { value: nextIso, name: name ?? "" },
      } as ChangeEvent<HTMLInputElement>;
      onChange(syntheticEvent);
    }
  }

  function handleTextChange(e: ChangeEvent<HTMLInputElement>) {
    const nextText = e.target.value;
    setText(nextText);
    if (!nextText.trim()) {
      emitChange("");
      return;
    }
    const parsed = displayToIso(nextText);
    if (parsed !== null) {
      emitChange(parsed);
    }
  }

  function handleTextBlur(e: React.FocusEvent<HTMLInputElement>) {
    const parsed = displayToIso(text);
    if (parsed === null) {
      setText(isoToDisplay(currentIso));
    } else {
      setText(isoToDisplay(parsed));
      if (parsed !== currentIso) {
        emitChange(parsed);
      }
    }
    onBlur?.(e);
  }

  function handleNativePickerChange(e: ChangeEvent<HTMLInputElement>) {
    const nextIso = e.target.value;
    setText(isoToDisplay(nextIso));
    emitChange(nextIso);
  }

  function openPicker() {
    if (disabled) return;
    const picker = nativePickerRef.current;
    if (!picker) return;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback below
      }
    }
    picker.focus();
    picker.click();
  }

  return (
    <div className="relative w-full">
      <input ref={ref} type="hidden" name={name} value={currentIso} />
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={handleTextChange}
        onBlur={handleTextBlur}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder ?? "dd/mm/yyyy"}
        pattern="\d{2}/\d{2}/\d{4}"
        title="dd/mm/yyyy"
        onClick={openPicker}
        className={cn(fieldBaseClass, "min-h-10 cursor-pointer pr-10", className)}
      />
      <input
        ref={nativePickerRef}
        type="date"
        tabIndex={-1}
        aria-label={ariaLabel ?? "Pick a date"}
        value={currentIso}
        min={min}
        max={max}
        disabled={disabled}
        onChange={handleNativePickerChange}
        className="pointer-events-none absolute inset-0 h-0 w-0 opacity-0 pointer-coarse:pointer-events-auto pointer-coarse:z-10 pointer-coarse:h-full pointer-coarse:w-full pointer-coarse:cursor-pointer pointer-coarse:text-base"
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={openPicker}
        aria-label="Open calendar"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)] disabled:opacity-50"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
      </button>
    </div>
  );
});
