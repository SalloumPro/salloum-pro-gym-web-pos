"use client";

import { softDeleteItem } from "@/app/actions/catalog";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export function DeleteItemButton({
  id,
  hasReceipts = false,
}: {
  id: string;
  hasReceipts?: boolean;
}) {
  if (hasReceipts) return null;

  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this item?"
      onConfirm={async () => {
        await softDeleteItem(id);
      }}
    />
  );
}
