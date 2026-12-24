"use client";

import { useTransition } from "react";
import { IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/button";

export function ConfirmDeleteButton({
  label = "Delete",
  confirmMessage = "Delete this record?",
  onConfirm,
}: {
  label?: string;
  confirmMessage?: string;
  onConfirm: () => Promise<void>;
}) {
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      variant="danger"
      icon={<IconTrash />}
      className="!min-h-8 px-2.5 py-1 text-xs max-sm:min-w-8"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(confirmMessage)) return;
        start(async () => {
          await onConfirm();
        });
      }}
    >
      {pending ? "…" : label}
    </Button>
  );
}
