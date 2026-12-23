"use client";

import { softDeleteCustomer } from "@/app/actions/customers";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export function DeleteCustomerButton({
  id,
  hasReceipts = false,
}: {
  id: string;
  hasReceipts?: boolean;
}) {
  if (hasReceipts) return null;

  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this customer?"
      onConfirm={async () => {
        await softDeleteCustomer(id);
      }}
    />
  );
}
