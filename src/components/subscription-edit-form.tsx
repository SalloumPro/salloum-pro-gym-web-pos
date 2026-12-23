"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { updateSubscription } from "@/app/actions/catalog";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/modal";
import { cn } from "@/lib/format";

type SaveState = { ok: true } | { ok: false; error: string } | null;

async function saveSubscription(_prev: SaveState, formData: FormData): Promise<SaveState> {
  try {
    await updateSubscription(formData);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save subscription plan",
    };
  }
}

export function SubscriptionEditForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(saveSubscription, null);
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
          Subscription plan saved successfully.
        </p>
      ) : null}

      {state && !state.ok ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save plan"}
      </Button>
    </form>
  );
}
