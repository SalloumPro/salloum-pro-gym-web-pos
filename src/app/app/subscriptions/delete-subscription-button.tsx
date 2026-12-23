"use client";

import { softDeleteSubscription } from "@/app/actions/catalog";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export function DeleteSubscriptionButton({
  id,
  hasReceipts = false,
}: {
  id: string;
  hasReceipts?: boolean;
}) {
  if (hasReceipts) return null;

  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this subscription plan?"
      onConfirm={async () => {
        await softDeleteSubscription(id);
      }}
    />
  );
}
