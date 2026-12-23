"use client";

import { useLayoutEffect } from "react";
import { IconMoon, IconSun } from "@/components/icons";
import { cn } from "@/lib/format";

export function toggleTheme() {
  const root = document.documentElement;
  const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
  root.setAttribute("data-theme", next);
  try {
    localStorage.setItem("theme", next);
  } catch {}
}

export function ThemeToggle({ className }: { className?: string }) {
  // React's dev remount resets <html> attributes; re-apply the stored preference.
  useLayoutEffect(() => {
    try {
      const stored = localStorage.getItem("theme");
      if (stored === "light" || stored === "dark") {
        document.documentElement.setAttribute("data-theme", stored);
      }
      if (localStorage.getItem("sidebar") === "collapsed") {
        document.documentElement.setAttribute("data-sidebar", "collapsed");
      }
    } catch {}
  }, []);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light or dark theme"
      title="Toggle theme"
      className={cn(
        "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)]/70 text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:text-[var(--brand)]",
        className,
      )}
    >
      <IconSun className="theme-icon-dark h-5 w-5" />
      <IconMoon className="theme-icon-light h-5 w-5" />
    </button>
  );
}
