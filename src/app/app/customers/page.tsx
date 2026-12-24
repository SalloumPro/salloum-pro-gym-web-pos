import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DataTable, Td, Tr } from "@/components/data-table";
import { SummaryStrip } from "@/components/summary-strip";
import { IconReport } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { createCustomer, updateCustomer } from "@/app/actions/customers";
import { CustomerFormFields } from "@/components/customer-form-fields";
import { FormDialog } from "@/components/form-dialog";
import { BalancePayOffCell } from "@/components/balance-payoff-cell";
import { getAccountFeatures } from "@/lib/account-features";
import { prisma } from "@/lib/prisma";
import { canAccess, requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDate,
  hasLiveMembership,
  money,
  subscriptionStatusRowClass,
} from "@/lib/format";
import { Prisma } from "@prisma/client";

const NEAR_EXPIRY_DAYS = 7;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    ageFrom?: string;
    ageTo?: string;
    haveBalance?: string;
    plan?: string;
    expiry?: string;
    active?: string;
    edit?: string;
  }>;
}) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const accountId = session.user.accountId;
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const ageFrom = sp.ageFrom?.trim() ?? "";
  const ageTo = sp.ageTo?.trim() ?? "";
  const haveBalance = sp.haveBalance === "1" || sp.haveBalance === "on";
  const planId = sp.plan ?? "all";
  const expiry = sp.expiry ?? "all";
  const activeFilter = sp.active ?? "all";
  const editId = sp.edit ?? "";

  const features = await getAccountFeatures(accountId);
  const nearExpiryDays = features.nearExpiryDays;
  const now = new Date();
  const nearExpiryCutoff = new Date(now.getTime() + nearExpiryDays * 24 * 60 * 60 * 1000);
  const and: Prisma.CustomerWhereInput[] = [{ accountId, isDeleted: false }];

  if (query) {
    and.push({
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { phone: { contains: query, mode: "insensitive" } },
      ],
    });
  }

  const ageFromNum = ageFrom === "" ? null : Number.parseInt(ageFrom, 10);
  const ageToNum = ageTo === "" ? null : Number.parseInt(ageTo, 10);
  if (ageFromNum != null && !Number.isNaN(ageFromNum)) {
    and.push({ age: { gte: ageFromNum } });
  }
  if (ageToNum != null && !Number.isNaN(ageToNum)) {
    and.push({ age: { lte: ageToNum } });
  }

  if (haveBalance) {
    and.push({ balance: { gt: 0 } });
  }

  if (planId !== "all") {
    and.push({ currentSubscriptionId: planId });
  }

  if (expiry === "subscribed") {
    and.push({
      isUnsubscribed: false,
      OR: [
        { subscriptionSessionsLeft: null, subscriptionExpiryDate: { gte: now } },
        { subscriptionSessionsLeft: { gt: 0 } },
      ],
    });
  } else if (expiry === "near") {
    and.push({
      isUnsubscribed: false,
      OR: [
        {
          subscriptionSessionsLeft: null,
          subscriptionExpiryDate: { gte: now, lte: nearExpiryCutoff },
        },
        { subscriptionSessionsLeft: { gt: 0, lte: 2 } },
      ],
    });
  } else if (expiry === "unsubscribed") {
    and.push({
      OR: [
        { isUnsubscribed: true },
        { subscriptionSessionsLeft: { lte: 0 } },
        {
          subscriptionSessionsLeft: null,
          OR: [{ subscriptionExpiryDate: null }, { subscriptionExpiryDate: { lt: now } }],
        },
      ],
    });
  }

  if (activeFilter === "yes") and.push({ isActive: true });
  if (activeFilter === "no") and.push({ isActive: false });

  const where: Prisma.CustomerWhereInput = { AND: and };

  const [customers, editing, plans] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { name: "asc" },
      take: 300,
    }),
    editId
      ? prisma.customer.findFirst({
          where: { id: editId, accountId, isDeleted: false },
        })
      : Promise.resolve(null),
    prisma.subscription.findMany({
      where: { accountId, isDeleted: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const subscribedCount = customers.filter((c) => hasLiveMembership(c, now)).length;
  const unsubscribedCount = customers.length - subscribedCount;
  const haveBalanceCount = customers.filter((c) => Number(c.balance) > 0).length;
  const totalBalance = customers.reduce((sum, c) => sum + Number(c.balance), 0);

  const dobValue = editing?.dateOfBirth
    ? editing.dateOfBirth.toISOString().slice(0, 10)
    : "";

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Member profiles, balances, and membership status."
        actions={
          <>
            <Link href="/app/customers/reports">
              <Button variant="secondary" icon={<IconReport />}>Reports</Button>
            </Link>
            {canAccess(session, PERMISSIONS.addCustomer) ? (
              <FormDialog
                title="New customer"
                triggerLabel="+ New customer"
                action={createCustomer}
                submitLabel="Save customer"
                size="lg"
              >
                <CustomerFormFields layout="dialog" />
              </FormDialog>
            ) : null}
          </>
        }
      />

      <form className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-4">
        <h3 className="mb-3 font-[family-name:var(--font-display)] text-lg">Filters</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <div>
            <Label htmlFor="q">Full name or phone</Label>
            <Input
              id="q"
              name="q"
              defaultValue={query}
              placeholder="Search name or phone…"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="ageFrom">Age from</Label>
              <Input
                id="ageFrom"
                name="ageFrom"
                type="number"
                min={0}
                step={1}
                defaultValue={ageFrom}
                placeholder="From"
              />
            </div>
            <div>
              <Label htmlFor="ageTo">Age to</Label>
              <Input
                id="ageTo"
                name="ageTo"
                type="number"
                min={0}
                step={1}
                defaultValue={ageTo}
                placeholder="To"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="plan">Subscription plan</Label>
            <Select id="plan" name="plan" defaultValue={planId}>
              <option value="all">All plans</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="expiry">Expiry status</Label>
            <Select id="expiry" name="expiry" defaultValue={expiry}>
              <option value="all">All expiry statuses</option>
              <option value="subscribed">Subscribed</option>
              <option value="near">Near expiry</option>
              <option value="unsubscribed">Unsubscribed</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="active">Status</Label>
            <Select id="active" name="active" defaultValue={activeFilter}>
              <option value="all">All statuses</option>
              <option value="yes">Active</option>
              <option value="no">Inactive</option>
            </Select>
          </div>
          <div className="flex items-end">
            <label className="flex min-h-10 items-center gap-2 text-sm text-[var(--ink-muted)]">
              <input
                type="checkbox"
                name="haveBalance"
                value="1"
                defaultChecked={haveBalance}
                className="size-4 rounded border-[var(--line)]"
              />
              Have balance
            </label>
          </div>
          <div className="flex items-end sm:col-span-2 lg:col-span-1">
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">
              Apply filters
            </Button>
          </div>
        </div>
      </form>

      <SummaryStrip
        items={[
          { label: "Customers", value: customers.length },
          { label: "Subscribed", value: subscribedCount },
          { label: "Unsubscribed", value: unsubscribedCount },
          { label: "Have Balance", value: haveBalanceCount },
          { label: "Total Balance", value: money(totalBalance) },
        ]}
      />

      <div className="mb-6 space-y-4 sm:space-y-6">
        <DataTable
          columns={[
            "Fullname",
            "Phone",
            "Age",
            "Balance",
            "Subscription",
            "Expiry",
            "Active",
          ]}
          empty={customers.length === 0}
        >
          {customers.map((c) => (
            <Tr
              key={c.id}
              href={`/app/customers/${c.id}`}
              className={subscriptionStatusRowClass({
                expiryDate: c.subscriptionExpiryDate,
                isUnsubscribed: c.isUnsubscribed,
                subscriptionName: c.subscriptionName,
                currentSubscriptionId: c.currentSubscriptionId,
                nearExpiryDays,
                sessionsLeft: c.subscriptionSessionsLeft,
              })}
            >
              <Td className="font-medium">{c.name}</Td>
              <Td>{c.phone ?? "—"}</Td>
              <Td>{c.age ?? "—"}</Td>
              <Td sortValue={Number(c.balance)}>
                <BalancePayOffCell
                  customerId={c.id}
                  customerName={c.name}
                  balance={Number(c.balance)}
                />
              </Td>
              <Td>{c.subscriptionName ?? "—"}</Td>
              <Td>
                {c.subscriptionSessionsLeft != null
                  ? `${c.subscriptionSessionsLeft} sessions left`
                  : formatDate(c.subscriptionExpiryDate)}
              </Td>
              <Td>{c.isActive ? "Yes" : "No"}</Td>
            </Tr>
          ))}
        </DataTable>
      </div>

      {editing ? (
        <FormDialog
          key={editing.id}
          title="Edit customer"
          description={`${editing.code} · ${editing.name}`}
          hideTrigger
          defaultOpen
          closeHref="/app/customers"
          action={updateCustomer}
          submitLabel="Save changes"
          size="lg"
        >
          <input type="hidden" name="id" value={editing.id} />
          <CustomerFormFields
            layout="dialog"
            defaultName={editing.name}
            defaultPhone={editing.phone ?? ""}
            defaultAge={editing.age != null ? String(editing.age) : ""}
            defaultDob={dobValue}
            defaultGender={editing.gender}
            defaultAddress={editing.address ?? ""}
            defaultNotes={editing.notes ?? ""}
          />
          <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
            <input type="checkbox" name="isActive" defaultChecked={editing.isActive} />
            Active
          </label>
        </FormDialog>
      ) : null}
    </div>
  );
}
