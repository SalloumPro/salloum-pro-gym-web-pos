"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { createBalancePayOff } from "@/app/actions/sales";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { money } from "@/lib/format";

export function BalancePayOffCell({
  customerId,
  customerName,
  balance,
}: {
  customerId: string;
  customerName: string;
  balance: number;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const canPayOff = balance > 0;

  useEffect(() => {
    if (!open) return;
    setAmount(balance > 0 ? String(balance) : "");
    setError("");
    const t = window.setTimeout(() => inputRef.current?.select(), 0);
    return () => window.clearTimeout(t);
  }, [open, balance]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  function submit() {
    setError("");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter a valid amount");
      return;
    }
    if (value > balance) {
      setError(`Amount cannot exceed ${money(balance)}`);
      return;
    }
    start(async () => {
      try {
        await createBalancePayOff(customerId, value);
        setOpen(false);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Pay off failed";
        if (message.includes("NEXT_REDIRECT")) throw err;
        setError(message);
      }
    });
  }

  return (
    <>
      {canPayOff ? (
        <button
          type="button"
          data-row-stop
          className="rounded font-medium text-[var(--brand)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-soft)]"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          {money(balance)}
        </button>
      ) : (
        <span>{money(balance)}</span>
      )}

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-row-stop
              className="fixed inset-0 z-[70] flex items-center justify-center bg-[#020410]/60 p-4 backdrop-blur-sm"
              onClick={(e) => {
                e.stopPropagation();
                if (!pending && e.target === e.currentTarget) setOpen(false);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <h3
                  id={titleId}
                  className="font-[family-name:var(--font-display)] text-lg text-[var(--ink)]"
                >
                  Pay off balance
                </h3>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">
                  {customerName} · Current balance {money(balance)}
                </p>

                <div className="mt-4">
                  <Label htmlFor={`payoff-${customerId}`}>Amount</Label>
                  <Input
                    ref={inputRef}
                    id={`payoff-${customerId}`}
                    type="number"
                    min={0.01}
                    step="0.01"
                    inputMode="decimal"
                    value={amount}
                    disabled={pending}
                    onChange={(e) => setAmount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        submit();
                      }
                    }}
                  />
                </div>

                {error ? (
                  <p className="mt-2 text-sm text-rose-600" role="alert">
                    {error}
                  </p>
                ) : null}

                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="button" disabled={pending} onClick={submit}>
                    {pending ? "Saving…" : "Accept"}
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
