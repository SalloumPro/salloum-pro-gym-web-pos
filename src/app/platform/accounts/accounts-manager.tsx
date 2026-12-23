"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DataTable, Td, Tr } from "@/components/data-table";
import { IconEye, IconEyeOff } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Label, TextArea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  revealAccountDatabaseUrl,
  revealAccountPassword,
  updateTenantAccount,
} from "@/app/actions/settings";
import { cn, formatDate } from "@/lib/format";

export type AccountRow = {
  id: string;
  slug: string;
  name: string;
  companyName: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  isPlatform: boolean;
  isActive: boolean;
  expiresAt: string | null;
  hasCustomDatabase: boolean;
};

export function AccountsManager({ accounts }: { accounts: AccountRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AccountRow | null>(null);
  const [revealedPassword, setRevealedPassword] = useState<string | null | undefined>(undefined);
  const [revealing, setRevealing] = useState(false);
  const [revealedDbUrl, setRevealedDbUrl] = useState<string | null | undefined>(undefined);
  const [revealingDbUrl, setRevealingDbUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function closeModal() {
    if (pending) return;
    setEditing(null);
    setRevealedPassword(undefined);
    setRevealedDbUrl(undefined);
    setError(null);
  }

  async function toggleRevealDbUrl() {
    if (!editing) return;
    if (revealedDbUrl !== undefined) {
      setRevealedDbUrl(undefined);
      return;
    }
    setRevealingDbUrl(true);
    try {
      const res = await revealAccountDatabaseUrl(editing.id);
      setRevealedDbUrl(res.databaseUrl);
    } catch {
      setRevealedDbUrl(null);
    } finally {
      setRevealingDbUrl(false);
    }
  }

  async function toggleRevealPassword() {
    if (!editing) return;
    if (revealedPassword !== undefined) {
      setRevealedPassword(undefined);
      return;
    }
    setRevealing(true);
    try {
      const res = await revealAccountPassword(editing.id);
      setRevealedPassword(res.password);
    } catch {
      setRevealedPassword(null);
    } finally {
      setRevealing(false);
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      try {
        await updateTenantAccount(formData);
        setEditing(null);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update account");
      }
    });
  }

  return (
    <>
      <DataTable
        columns={[
          "Username",
          "Expiry Date",
          "Sport Club Name",
          "Contact Person",
          "Phone Number",
          "Address",
          "Note",
          "Database",
          "Active",
        ]}
        empty={accounts.length === 0}
      >
        {accounts.map((a) => {
          const isExpired = a.expiresAt ? new Date(a.expiresAt) < new Date() : false;
          return (
            <Tr
              key={a.id}
              onClick={() => {
                setError(null);
                setRevealedPassword(undefined);
                setRevealedDbUrl(undefined);
                setEditing(a);
              }}
              className={cn(
                "cursor-pointer hover:bg-[var(--brand-soft)]",
                isExpired && "bg-rose-500/10",
              )}
            >
              <Td className="font-mono text-xs">{a.slug}</Td>
              <Td className={cn(isExpired && "font-semibold text-rose-500")}>
                {a.expiresAt ? formatDate(a.expiresAt) : "—"}
              </Td>
              <Td className="font-medium">{a.name}</Td>
              <Td>{a.companyName ?? "—"}</Td>
              <Td>{a.phone ?? "—"}</Td>
              <Td>{a.address ?? "—"}</Td>
              <Td className="max-w-xs truncate">{a.notes ?? "—"}</Td>
              <Td>
                <span
                  className={cn(
                    "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
                    a.hasCustomDatabase
                      ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "text-[var(--ink-muted)]",
                  )}
                >
                  {a.hasCustomDatabase ? "Custom" : "Default"}
                </span>
              </Td>
              <Td>{a.isActive ? "Yes" : "No"}</Td>
            </Tr>
          );
        })}
      </DataTable>

      <Modal
        open={Boolean(editing)}
        onClose={closeModal}
        title="Edit account"
        description={editing ? `Editing ${editing.name} (${editing.slug})` : undefined}
        size="lg"
        footer={
          <>
            <Button type="button" variant="outline" onClick={closeModal} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form="edit-tenant-account-form" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        {editing ? (
          <form
            id="edit-tenant-account-form"
            key={editing.id}
            onSubmit={onSubmit}
            className="space-y-4"
          >
            <input type="hidden" name="id" value={editing.id} />

            <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
              <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                Login info
              </legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="edit-slug">Username</Label>
                  <Input id="edit-slug" name="slug" defaultValue={editing.slug} required />
                </div>
                <div>
                  <Label htmlFor="edit-password">New password</Label>
                  <Input
                    id="edit-password"
                    name="password"
                    type="password"
                    minLength={6}
                    placeholder="Leave blank to keep"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-expiresAt">Expiry date</Label>
                  <Input
                    id="edit-expiresAt"
                    name="expiresAt"
                    type="date"
                    defaultValue={editing.expiresAt ? editing.expiresAt.slice(0, 10) : ""}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs">
                <span className="text-[var(--ink-muted)]">
                  Current password:{" "}
                  <span className="font-mono text-[var(--ink)]">
                    {revealedPassword === undefined
                      ? "••••••••"
                      : revealedPassword === null
                        ? "Not stored yet (set a new password to enable viewing)"
                        : revealedPassword}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={revealing}
                  onClick={toggleRevealPassword}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[var(--brand)] transition hover:bg-[var(--brand-soft)]"
                >
                  {revealedPassword !== undefined ? (
                    <>
                      <IconEyeOff className="h-3.5 w-3.5" />
                      Hide
                    </>
                  ) : (
                    <>
                      <IconEye className="h-3.5 w-3.5" />
                      {revealing ? "Loading…" : "View"}
                    </>
                  )}
                </button>
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
              <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                Sport club info
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="edit-name">Sport club name</Label>
                  <Input id="edit-name" name="name" defaultValue={editing.name} required />
                </div>
                <div>
                  <Label htmlFor="edit-companyName">Contact person</Label>
                  <Input
                    id="edit-companyName"
                    name="companyName"
                    defaultValue={editing.companyName ?? ""}
                  />
                </div>
                <div>
                  <Label htmlFor="edit-phone">Phone number</Label>
                  <Input id="edit-phone" name="phone" defaultValue={editing.phone ?? ""} />
                </div>
                <div>
                  <Label htmlFor="edit-address">Address</Label>
                  <Input id="edit-address" name="address" defaultValue={editing.address ?? ""} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="edit-notes">Note</Label>
                  <TextArea
                    id="edit-notes"
                    name="notes"
                    rows={2}
                    defaultValue={editing.notes ?? ""}
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3.5">
              <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
                Database connection
              </legend>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs">
                <span className="min-w-0 break-all text-[var(--ink-muted)]">
                  Current database:{" "}
                  <span className="font-mono text-[var(--ink)]">
                    {!editing.hasCustomDatabase
                      ? "Default website database"
                      : revealedDbUrl === undefined
                        ? "Custom (••••••••)"
                        : revealedDbUrl ?? "Default website database"}
                  </span>
                </span>
                {editing.hasCustomDatabase ? (
                  <button
                    type="button"
                    disabled={revealingDbUrl}
                    onClick={toggleRevealDbUrl}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-medium text-[var(--brand)] transition hover:bg-[var(--brand-soft)]"
                  >
                    {revealedDbUrl !== undefined ? (
                      <>
                        <IconEyeOff className="h-3.5 w-3.5" />
                        Hide
                      </>
                    ) : (
                      <>
                        <IconEye className="h-3.5 w-3.5" />
                        {revealingDbUrl ? "Loading…" : "View"}
                      </>
                    )}
                  </button>
                ) : null}
              </div>
              <div>
                <Label htmlFor="edit-databaseUrl">
                  {editing.hasCustomDatabase
                    ? "New connection string"
                    : "Connection string (optional)"}
                </Label>
                <Input
                  id="edit-databaseUrl"
                  name="databaseUrl"
                  type="text"
                  placeholder={
                    editing.hasCustomDatabase
                      ? "Leave blank to keep current connection string"
                      : "Leave blank to use default database (postgresql://user:pass@host:5432/db)"
                  }
                  className="font-mono text-xs"
                />
              </div>
              {editing.hasCustomDatabase ? (
                <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    name="clearDatabaseUrl"
                    className="size-3.5 rounded border-[var(--line)]"
                  />
                  Reset to default website database
                </label>
              ) : null}
            </fieldset>

            {!editing.isPlatform ? (
              <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
                <input
                  type="checkbox"
                  name="isActive"
                  defaultChecked={editing.isActive}
                  className="size-4 rounded border-[var(--line)]"
                />
                Active
              </label>
            ) : (
              <input type="hidden" name="isActive" value="on" />
            )}

            {error ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        ) : null}
      </Modal>
    </>
  );
}
