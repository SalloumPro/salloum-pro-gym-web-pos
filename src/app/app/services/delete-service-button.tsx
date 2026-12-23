"use client";

import { softDeleteService } from "@/app/actions/catalog";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export function DeleteServiceButton({ id }: { id: string }) {
  return (
    <ConfirmDeleteButton
      confirmMessage="Delete this service?"
      onConfirm={async () => {
        await softDeleteService(id);
      }}
    />
  );
}
