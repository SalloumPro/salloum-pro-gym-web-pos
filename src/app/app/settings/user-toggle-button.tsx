"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toggleUserActive } from "@/app/actions/settings";

export function UserToggleButton({
  userId,
  isActive,
}: {
  userId: string;
  isActive: boolean;
}) {
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      variant="ghost"
      className="text-xs"
      disabled={pending}
      onClick={() => start(() => toggleUserActive(userId, !isActive))}
    >
      {isActive ? "Deactivate" : "Activate"}
    </Button>
  );
}
