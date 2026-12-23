"use client";

import { useTransition } from "react";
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
      className="!min-h-8 px-2.5 py-1 text-xs"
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
