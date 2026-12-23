import { PageHeader } from "@/components/page-header";
import { FormDialog } from "@/components/form-dialog";
import { Input, Label, TextArea } from "@/components/ui/input";
import { createTenantAccount } from "@/app/actions/settings";
import { masterPrisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { AccountsManager } from "./accounts-manager";

export default async function PlatformAccountsPage() {
  const session = await requireSession();
  if (!session.user.isPlatform) redirect("/app/home");

  const accounts = await masterPrisma.account.findMany({
    where: { isDeleted: false },
    orderBy: [{ isPlatform: "desc" }, { name: "asc" }],
  });

  const rows = accounts.map((a) => ({
    id: a.id,
    slug: a.slug,
    name: a.name,
    companyName: a.companyName,
    phone: a.phone,
    address: a.address,
    notes: a.notes,
    isPlatform: a.isPlatform,
    isActive: a.isActive,
    expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
    hasCustomDatabase: Boolean(a.databaseUrl),
  }));

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Salloum platform can create many gym accounts. Click any row to edit."
        actions={
          <FormDialog
            title="New tenant account"
            description="Creates an isolated gym account with login credentials."
            triggerLabel="+ New account"
            action={createTenantAccount}
            submitLabel="Create account"
            size="lg"
          >
            <div className="space-y-4">
              <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                  Login info
                </legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="slug">Username</Label>
                    <Input id="slug" name="slug" placeholder="north-gym" required />
                  </div>
                  <div>
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      minLength={6}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="expiresAt">Expiry date</Label>
                    <Input id="expiresAt" name="expiresAt" type="date" />
                  </div>
                </div>
              </fieldset>

              <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                  Sport club info
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="name">Sport club name</Label>
                    <Input id="name" name="name" placeholder="North Gym" required />
                  </div>
                  <div>
                    <Label htmlFor="companyName">Contact person</Label>
                    <Input id="companyName" name="companyName" />
                  </div>
                  <div>
                    <Label htmlFor="phone">Phone number</Label>
                    <Input id="phone" name="phone" />
                  </div>
                  <div>
                    <Label htmlFor="address">Address</Label>
                    <Input id="address" name="address" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="notes">Note</Label>
                    <TextArea id="notes" name="notes" rows={2} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                  Database connection
                </legend>
                <div>
                  <Label htmlFor="databaseUrl">Connection string (optional)</Label>
                  <Input
                    id="databaseUrl"
                    name="databaseUrl"
                    type="text"
                    placeholder="Leave blank to use default database (postgresql://user:pass@host:5432/db)"
                    className="font-mono text-xs"
                  />
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    When blank, this account uses the default website database.
                  </p>
                </div>
              </fieldset>
            </div>
          </FormDialog>
        }
      />

      <AccountsManager accounts={rows} />
    </div>
  );
}
