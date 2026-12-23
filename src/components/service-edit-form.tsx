"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { updateService } from "@/app/actions/catalog";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/modal";
import { cn } from "@/lib/format";

type SaveState = { ok: true } | { ok: false; error: string } | null;

async function saveService(_prev: SaveState, formData: FormData): Promise<SaveState> {
  try {
    await updateService(formData);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save service",
    };
  }
}

export function ServiceEditForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(saveService, null);
  const dialog = useDialog();
  const [dismissedState, setDismissedState] = useState<typeof state>(null);
  const showSuccess = Boolean(state?.ok) && dismissedState !== state;

  useEffect(() => {
    if (state?.ok) dialog?.close();
  }, [state, dialog]);

  return (
    <form
      action={formAction}
      className={cn(className)}
      onInput={() => {
        if (showSuccess) setDismissedState(state);
      }}
    >
      {children}

      {showSuccess ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Service saved successfully.
        </p>
      ) : null}

      {state && !state.ok ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save service"}
      </Button>
    </form>
  );
}
