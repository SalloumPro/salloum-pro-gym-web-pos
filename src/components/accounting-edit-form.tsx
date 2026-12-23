"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import {
  saveExpenseForm,
  saveSupplierForm,
  type SaveAccountingState,
} from "@/app/actions/accounting";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/modal";
import { cn } from "@/lib/format";

function AccountingEditForm({
  className,
  children,
  action,
  successLabel,
  submitLabel,
}: {
  className?: string;
  children: ReactNode;
  action: (prev: SaveAccountingState, formData: FormData) => Promise<SaveAccountingState>;
  successLabel: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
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
          {successLabel}
        </p>
      ) : null}

      {state && !state.ok ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

export function SupplierEditForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <AccountingEditForm
      className={className}
      action={saveSupplierForm}
      successLabel="Supplier saved successfully."
      submitLabel="Save supplier"
    >
      {children}
    </AccountingEditForm>
  );
}

export function ExpenseEditForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <AccountingEditForm
      className={className}
      action={saveExpenseForm}
      successLabel="Expense saved successfully."
      submitLabel="Save expense"
    >
      {children}
    </AccountingEditForm>
  );
}
