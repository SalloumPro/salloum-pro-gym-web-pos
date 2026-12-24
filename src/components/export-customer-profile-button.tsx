"use client";

import Link from "next/link";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type {
  ReceiptSortKey,
  SubscriptionSortKey,
} from "@/lib/customer-profile-sort";

export function ExportCustomerProfileButton({
  customerId,
  subscriptionSort = "expiry",
  receiptsSort = "date",
}: {
  customerId: string;
  subscriptionSort?: SubscriptionSortKey;
  receiptsSort?: ReceiptSortKey;
}) {
  const href = `/app/customers/${customerId}/report?subsSort=${encodeURIComponent(subscriptionSort)}&receiptsSort=${encodeURIComponent(receiptsSort)}`;

  return (
    <Link href={href}>
      <Button type="button" variant="secondary" icon={<IconReport />}>
        Report
      </Button>
    </Link>
  );
}
