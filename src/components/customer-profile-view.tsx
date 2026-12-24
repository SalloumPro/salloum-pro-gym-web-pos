"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { IconArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CustomerFormFields } from "@/components/customer-form-fields";
import {
  CustomerSalesReceipts,
  type CustomerReceiptRow,
} from "@/components/customer-sales-receipts";
import {
  CustomerSubscriptionsList,
  type CustomerSubscriptionRow,
} from "@/components/customer-subscriptions-list";
import { CustomerEditForm } from "@/components/confirm-save-customer-button";
import { DetailsCard } from "@/components/details-card";
import { ExportCustomerProfileButton } from "@/components/export-customer-profile-button";
import { DeleteCustomerButton } from "@/app/app/customers/delete-customer-button";
import { money } from "@/lib/format";
import type {
  ReceiptSortKey,
  SubscriptionSortKey,
} from "@/lib/customer-profile-sort";

export function CustomerProfileView({
  customer,
  subscriptions,
  receipts,
  receiptCount,
  dobValue,
}: {
  customer: {
    id: string;
    name: string;
    code: string;
    balance: number;
    age: number | null;
    phone: string | null;
    gender: string;
    address: string | null;
    notes: string | null;
    isActive: boolean;
  };
  subscriptions: CustomerSubscriptionRow[];
  receipts: CustomerReceiptRow[];
  receiptCount: number;
  dobValue: string;
}) {
  const [subscriptionSort, setSubscriptionSort] =
    useState<SubscriptionSortKey>("expiry");
  const [receiptsSort, setReceiptsSort] = useState<ReceiptSortKey>("date");

  return (
    <div>
      <PageHeader
        title={customer.name}
        description={`${customer.code} · Balance ${money(customer.balance)}${
          customer.age != null ? ` · Age ${customer.age}` : ""
        }`}
        actions={
          <div className="flex flex-wrap gap-2">
            <ExportCustomerProfileButton
              customerId={customer.id}
              subscriptionSort={subscriptionSort}
              receiptsSort={receiptsSort}
            />
            <Link href="/app/customers">
              <Button variant="outline" icon={<IconArrowLeft />}>Back</Button>
            </Link>
            <DeleteCustomerButton id={customer.id} hasReceipts={receiptCount > 0} />
          </div>
        }
      />

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <DetailsCard
          title="Customer data"
          editTitle="Edit customer"
          editDescription={customer.code}
          editSize="lg"
          fields={[
            { label: "Fullname", value: customer.name, wide: true },
            { label: "Phone", value: customer.phone },
            { label: "Code", value: customer.code },
            { label: "Date of birth", value: dobValue },
            { label: "Age", value: customer.age },
            { label: "Gender", value: formatGender(customer.gender) },
            { label: "Active", value: customer.isActive ? "Yes" : "No" },
            { label: "Address", value: customer.address, wide: true },
            { label: "Notes", value: customer.notes, wide: true },
          ]}
        >
          <CustomerEditForm className="space-y-3">
            <input type="hidden" name="id" value={customer.id} />
            <CustomerFormFields
              layout="dialog"
              defaultName={customer.name}
              defaultPhone={customer.phone ?? ""}
              defaultAge={customer.age != null ? String(customer.age) : ""}
              defaultDob={dobValue}
              defaultGender={customer.gender}
              defaultAddress={customer.address ?? ""}
              defaultNotes={customer.notes ?? ""}
            />
            <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input type="checkbox" name="isActive" defaultChecked={customer.isActive} />
              Active
            </label>
          </CustomerEditForm>
        </DetailsCard>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
            <CustomerSubscriptionsList
              subscriptions={subscriptions}
              sortKey={subscriptionSort}
              onSortKeyChange={setSubscriptionSort}
            />
          </section>

          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:rounded-2xl sm:p-5">
            <div className="mb-1">
              <h3 className="font-[family-name:var(--font-display)] text-base sm:text-lg">
                Sales receipts
              </h3>
            </div>
            <div className="mt-4">
              <CustomerSalesReceipts
                customerId={customer.id}
                customerName={customer.name}
                balance={customer.balance}
                receipts={receipts}
                sortKey={receiptsSort}
                onSortKeyChange={setReceiptsSort}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function formatGender(gender: string) {
  if (gender === "MALE") return "Male";
  if (gender === "FEMALE") return "Female";
  return null;
}
