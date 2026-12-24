"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { saveStoreSettings } from "@/app/actions/settings";

export function StoreSettingsForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setMessage(null);

    startTransition(async () => {
      try {
        await saveStoreSettings(formData);
        setMessage({ type: "success", text: "Settings saved successfully." });
        router.refresh();
      } catch (err) {
        setMessage({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to save settings.",
        });
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => {
        if (message?.type === "success") setMessage(null);
      }}
      className="w-full space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-6"
    >
      {children}

      {message ? (
        <p
          role="status"
          className={
            message.type === "success"
              ? "rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
              : "rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          }
        >
          {message.text}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}
