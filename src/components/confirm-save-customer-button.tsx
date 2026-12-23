"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { updateCustomer } from "@/app/actions/customers";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/modal";
import { cn } from "@/lib/format";

type SaveState = { ok: true } | { ok: false; error: string } | null;

async function saveCustomer(_prev: SaveState, formData: FormData): Promise<SaveState> {
  try {
    await updateCustomer(formData);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save customer",
    };
  }
}

export function CustomerEditForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(saveCustomer, null);
  const dialog = useDialog();
  const [confirming, setConfirming] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (state?.ok) {
      setConfirming(false);
      setShowSuccess(true);
    }
  }

  useEffect(() => {
    if (state?.ok) dialog?.close();
  }, [state, dialog]);

  return (
    <form action={formAction} className={cn(className)}>
      {children}

      {showSuccess ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Customer data changed successfully.
        </p>
      ) : null}

      {state && !state.ok ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      ) : null}

      {!confirming ? (
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            setShowSuccess(false);
            setConfirming(true);
          }}
        >
          Save changes
        </Button>
      ) : (
        <div className="space-y-2">
          <p className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--ink)]">
            Are you sure to save these customer changes?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Accept"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
