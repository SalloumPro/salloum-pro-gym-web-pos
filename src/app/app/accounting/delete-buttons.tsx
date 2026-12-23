"use client";

import {
  softDeleteCashDrawerEntry,
  softDeleteExpense,
  softDeletePurchase,
  softDeleteSupplier,
} from "@/app/actions/accounting";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export function DeleteSupplierButton({ id }: { id: string }) {
  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this supplier?"
      onConfirm={async () => {
        await softDeleteSupplier(id);
      }}
    />
  );
}

export function DeleteExpenseButton({ id }: { id: string }) {
  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this expense?"
      onConfirm={async () => {
        await softDeleteExpense(id);
      }}
    />
  );
}

export function DeletePurchaseButton({ id }: { id: string }) {
  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this purchase? Stock will be reversed for tracked items."
      onConfirm={async () => {
        await softDeletePurchase(id);
      }}
    />
  );
}

export function DeleteCashDrawerButton({ id }: { id: string }) {
  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this cash drawer entry?"
      onConfirm={async () => {
        await softDeleteCashDrawerEntry(id);
      }}
    />
  );
}
