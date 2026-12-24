"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { DataTable, Td, Tr } from "@/components/data-table";
import { IconEye, IconEyeOff, IconPlus } from "@/components/icons";
import { HEADER_ACTIONS_SLOT_ID } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import {
  createAccountUser,
  deleteAccountUser,
  revealUserPassword,
  updateAccountUser,
} from "@/app/actions/settings";
import { PermissionsCombobox } from "./permissions-combobox";
import { USER_PERMISSION_OPTIONS, type PermissionCode } from "@/lib/permissions";
import { cn } from "@/lib/format";

export type SettingsUserRow = {
  id: string;
  username: string;
  displayName: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  lastLoginLabel: string;
  permissionCodes: PermissionCode[];
};

const permissionLabelMap = new Map<string, string>(
  USER_PERMISSION_OPTIONS.map((opt) => [opt.code, opt.label]),
);

export function UsersManager({
  users,
  currentUserId,
  accountName,
  allowedPermissionCodes,
  canViewPassword = false,
}: {
  users: SettingsUserRow[];
  currentUserId: string;
  accountName: string;
  allowedPermissionCodes: PermissionCode[];
  canViewPassword?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState<string | null | undefined>(undefined);
  const [revealing, setRevealing] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const usernameInputRef = useRef<HTMLInputElement>(null);

  const selectedUser = users.find((u) => u.id === selectedId) ?? null;
  const isEditingSelf = selectedUser?.id === currentUserId;

  const allowedOptions = useMemo(() => {
    const allowedSet = new Set<PermissionCode>(allowedPermissionCodes);
    return USER_PERMISSION_OPTIONS.filter((opt) => allowedSet.has(opt.code));
  }, [allowedPermissionCodes]);

  function clearSelection() {
    setSelectedId(null);
    setError(null);
    setUsernameError(null);
    setFormResetKey((k) => k + 1);
  }

  function handleSelect(id: string) {
    setSelectedId(id);
    setError(null);
    setUsernameError(null);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    setUsernameError(null);

    startTransition(async () => {
      try {
        const result = selectedUser
          ? await updateAccountUser(formData)
          : await createAccountUser(formData);

        if (!result.ok) {
          if (result.field === "username") {
            setUsernameError(result.error);
            requestAnimationFrame(() => {
              usernameInputRef.current?.focus();
              usernameInputRef.current?.select();
            });
          } else {
            setError(result.error);
          }
          return;
        }

        setAdding(false);
        clearSelection();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save user");
      }
    });
  }

  function handleDelete() {
    if (!selectedUser || selectedUser.id === currentUserId) return;
    if (!window.confirm(`Delete user "${selectedUser.displayName}"?`)) return;
    setError(null);
    setUsernameError(null);
    startTransition(async () => {
      try {
        await deleteAccountUser(selectedUser.id);
        clearSelection();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete user");
      }
    });
  }

  const formKey = selectedUser ? `edit-${selectedUser.id}` : `new-${formResetKey}`;
  const dialogOpen = Boolean(selectedUser) || adding;
  const headerSlot = useSyncExternalStore(
    noopSubscribe,
    () => document.getElementById(HEADER_ACTIONS_SLOT_ID),
    () => null,
  );

  function closeDialog() {
    if (isPending) return;
    setAdding(false);
    setRevealedPassword(undefined);
    clearSelection();
  }

  async function toggleRevealPassword() {
    if (!selectedUser) return;
    if (revealedPassword !== undefined) {
      setRevealedPassword(undefined);
      return;
    }
    setRevealing(true);
    try {
      const res = await revealUserPassword(selectedUser.id);
      setRevealedPassword(res.password);
    } catch {
      setRevealedPassword(null);
    } finally {
      setRevealing(false);
    }
  }

  return (
    <div>
      {headerSlot
        ? createPortal(
            <Button
              type="button"
              icon={<IconPlus />}
              onClick={() => {
                clearSelection();
                setAdding(true);
              }}
            >
              New user
            </Button>,
            headerSlot,
          )
        : null}
      <div className="min-w-0">
        <DataTable
          columns={["Display Name", "Username", "Last Login", "Permissions"]}
          empty={users.length === 0}
        >
          {users.map((u) => {
            const isSelected = u.id === selectedUser?.id;
            const isAdmin = u.role === "ADMIN" || u.role === "PLATFORM_ADMIN";
            const permCount = isAdmin
              ? USER_PERMISSION_OPTIONS.length
              : u.permissionCodes.length;
            return (
              <Tr
                key={u.id}
                onClick={() => handleSelect(u.id)}
                className={cn(
                  "cursor-pointer hover:bg-[var(--brand-soft)]",
                  isSelected && "bg-[var(--brand)]/10",
                )}
              >
                <Td className="font-medium">{u.displayName}</Td>
                <Td className="font-mono text-xs">{u.username}</Td>
                <Td>{u.lastLoginLabel}</Td>
                <Td className="text-xs text-[var(--ink-muted)]">
                  {permCount}
                </Td>
              </Tr>
            );
          })}
        </DataTable>
      </div>

      <Modal
        open={dialogOpen}
        onClose={closeDialog}
        title={selectedUser ? "Edit user" : "New user"}
        description={
          selectedUser ? (
            <>
              Editing <strong>{selectedUser.displayName}</strong>.
            </>
          ) : (
            <>
              Staff for <strong>{accountName}</strong> only see this account&apos;s data.
            </>
          )
        }
      >
        {error ? (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <form key={formKey} onSubmit={handleSubmit} autoComplete="off" className="space-y-3">
          {selectedUser ? (
            <input type="hidden" name="userId" value={selectedUser.id} />
          ) : null}
          <div>
            <Label htmlFor="displayName">Display name</Label>
            <Input
              id="displayName"
              name="displayName"
              required
              defaultValue={selectedUser?.displayName ?? ""}
            />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone"
              name="phone"
              defaultValue={selectedUser?.phone ?? ""}
            />
          </div>
          <div>
            <Label htmlFor="username">Username</Label>
            <Input
              ref={usernameInputRef}
              id="username"
              name="username"
              required
              autoComplete="off"
              defaultValue={selectedUser?.username ?? ""}
              aria-invalid={Boolean(usernameError)}
              onChange={() => {
                if (usernameError) setUsernameError(null);
              }}
              className={usernameError ? "border-red-500 focus:border-red-500" : undefined}
            />
            {usernameError ? (
              <p className="mt-1 text-xs text-red-600">{usernameError}</p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              minLength={6}
              required={!selectedUser}
              autoComplete="new-password"
              defaultValue=""
              placeholder={selectedUser ? "Leave blank to keep current" : ""}
            />
            {canViewPassword && selectedUser ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/40 px-3 py-1.5 text-xs">
                <span className="text-[var(--ink-muted)]">
                  Current:{" "}
                  <span className="font-mono text-[var(--ink)]">
                    {revealedPassword === undefined
                      ? "••••••••"
                      : revealedPassword === null
                        ? "Not stored yet"
                        : revealedPassword}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={revealing}
                  onClick={toggleRevealPassword}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium text-[var(--brand)] transition hover:bg-[var(--brand-soft)]"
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
            ) : null}
          </div>
          <div>
            <Label>Permissions</Label>
            <PermissionsCombobox
              key={formKey}
              options={allowedOptions}
              defaultSelected={selectedUser?.permissionCodes ?? []}
              disabled={isEditingSelf}
            />
            {isEditingSelf ? (
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                You cannot change your own permissions.
              </p>
            ) : null}
          </div>

          <div className="-mx-5 -mb-4 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface-2)]/40 px-5 py-3">
            {selectedUser && selectedUser.id !== currentUserId ? (
              <Button
                type="button"
                variant="danger"
                className="mr-auto"
                onClick={handleDelete}
                disabled={isPending}
              >
                Delete user
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={closeDialog} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving..."
                : selectedUser
                  ? "Save changes"
                  : "Create user"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function noopSubscribe() {
  return () => {};
}
