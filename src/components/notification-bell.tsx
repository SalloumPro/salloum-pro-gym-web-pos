"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, TextArea } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";

type Note = {
  receiptId: string;
  id: string;
  title: string;
  message: string;
  kind?: string;
  createdAt: string;
  readAt: string | null;
  from: string;
};

type UserOpt = {
  id: string;
  displayName: string;
  username: string;
  account?: { name: string; slug: string; isPlatform: boolean };
};

export function NotificationBell({ canPush = false }: { canPush?: boolean }) {
  const [open, setOpen] = useState(false);
  const [compose, setCompose] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [users, setUsers] = useState<UserOpt[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetMode, setTargetMode] = useState<"all" | "selected">("all");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [allowPush, setAllowPush] = useState(canPush);
  const panelRef = useRef<HTMLDivElement>(null);
  const loadedUsersRef = useRef(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (!res.ok) throw new Error("Could not load notifications");
    const data = (await res.json()) as {
      canPush: boolean;
      unread: number;
      notifications: Note[];
    };
    setAllowPush(data.canPush);
    setUnread(data.unread);
    setNotes(data.notifications);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!cancelled) await refresh();
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        await refresh();
        if (cancelled) return;
        if ((canPush || allowPush) && !loadedUsersRef.current) {
          const res = await fetch("/api/notifications/users", { cache: "no-store" });
          if (!res.ok) return;
          const data = (await res.json()) as { users: UserOpt[] };
          if (cancelled) return;
          setUsers(data.users);
          loadedUsersRef.current = true;
          setAllowPush(true);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not load notifications");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (!open) return;
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function send() {
    setError(null);
    setInfo(null);
    if (targetMode === "selected" && selectedUserIds.length === 0) {
      setError("Please select at least one user.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/notifications/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          userIds: targetMode === "selected" ? selectedUserIds : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; count?: number };
      if (!res.ok) throw new Error(data.error || "Could not send message");
      setTitle("");
      setMessage("");
      setTargetMode("all");
      setSelectedUserIds([]);
      setUserSearch("");
      setCompose(false);
      setInfo(`Message sent to ${data.count} user${data.count === 1 ? "" : "s"}`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send message");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative shrink-0" ref={panelRef}>
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)]/70 text-[var(--ink)] transition hover:border-[var(--brand)]/50 hover:text-[var(--brand)]"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0m6 0H9"
          />
        </svg>
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center animate-pulse-ring rounded-full bg-gradient-brand px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-pop">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
            <div>
              <p className="font-[family-name:var(--font-display)] text-base">Notifications</p>
              <p className="text-xs text-[var(--ink-muted)]">
                {unread ? `${unread} unread` : "All caught up"}
              </p>
            </div>
            <div className="flex gap-1">
              {allowPush ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="!min-h-8 px-2 text-xs"
                  onClick={() => setCompose((v) => !v)}
                >
                  {compose ? "Inbox" : "Push"}
                </Button>
              ) : null}
              {unread > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="!min-h-8 px-2 text-xs"
                  disabled={pending}
                  onClick={async () => {
                    setPending(true);
                    try {
                      await fetch("/api/notifications/read", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ all: true }),
                      });
                      setNotes((prev) =>
                        prev.map((n) => ({
                          ...n,
                          readAt: n.readAt ?? new Date().toISOString(),
                        })),
                      );
                      setUnread(0);
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Read all
                </Button>
              ) : null}
            </div>
          </div>

          {compose && allowPush ? (
            <div className="space-y-3 p-4">
              <p className="text-xs text-[var(--ink-muted)]">
                Only Salloum can push messages to account users.
              </p>
              <div>
                <Label htmlFor="notify-title">Title</Label>
                <Input
                  id="notify-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Announcement"
                />
              </div>
              <div>
                <Label htmlFor="notify-message">Message</Label>
                <TextArea
                  id="notify-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write a message for users…"
                />
              </div>
              <div className="space-y-2">
                <Label>Send to</Label>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-1">
                  <button
                    type="button"
                    onClick={() => setTargetMode("all")}
                    className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      targetMode === "all"
                        ? "bg-gradient-brand text-white shadow-glow"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    All users
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode("selected")}
                    className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      targetMode === "selected"
                        ? "bg-gradient-brand text-white shadow-glow"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Specified ({selectedUserIds.length})
                  </button>
                </div>

                {targetMode === "selected" ? (
                  <div className="space-y-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-2">
                    <Input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Filter users or clubs…"
                      className="!min-h-8 py-1 text-xs"
                    />
                    <div className="max-h-36 space-y-0.5 overflow-y-auto">
                      {users
                        .filter((u) => {
                          const q = userSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            (u.displayName || "").toLowerCase().includes(q) ||
                            u.username.toLowerCase().includes(q) ||
                            (u.account?.name || "").toLowerCase().includes(q)
                          );
                        })
                        .map((u) => {
                          const checked = selectedUserIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-[var(--surface-2)]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedUserIds((prev) =>
                                    prev.includes(u.id)
                                      ? prev.filter((id) => id !== u.id)
                                      : [...prev, u.id],
                                  )
                                }
                                className="size-3.5 rounded border-[var(--line)]"
                              />
                              <span className="truncate text-[var(--ink)]">
                                {u.account?.name ? `${u.account.name} · ` : ""}
                                {u.displayName || u.username}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                ) : null}
              </div>
              <Button type="button" className="w-full" disabled={pending} onClick={send}>
                {pending ? "Sending…" : "Push message"}
              </Button>
            </div>
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              {notes.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
                  No notifications yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--line)]">
                  {notes.map((n) => (
                    <li key={n.receiptId}>
                      <button
                        type="button"
                        className={`w-full px-4 py-3 text-left hover:bg-[var(--surface-2)] ${
                          n.readAt ? "" : "bg-[var(--brand-soft)]/40"
                        }`}
                        onClick={async () => {
                          if (n.readAt) return;
                          await fetch("/api/notifications/read", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ receiptId: n.receiptId }),
                          });
                          setNotes((prev) =>
                            prev.map((item) =>
                              item.receiptId === n.receiptId
                                ? { ...item, readAt: new Date().toISOString() }
                                : item,
                            ),
                          );
                          setUnread((c) => Math.max(0, c - 1));
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-[var(--ink)]">
                            {n.title}
                          </p>
                          {!n.readAt ? (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-muted)]">
                          {n.message}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--ink-faint)]">
                          {n.from} · {formatDateTime(n.createdAt)}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {error ? (
            <p className="border-t border-[var(--line)] px-4 py-2 text-xs text-rose-700">{error}</p>
          ) : null}
          {info ? (
            <p className="border-t border-[var(--line)] px-4 py-2 text-xs text-emerald-700">
              {info}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
