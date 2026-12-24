"use client";

import { useId, useState, type ReactNode } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { IconPlus } from "@/components/icons";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

/**
 * Pop-up form bound to a server action. Closes only after the action succeeds;
 * an error keeps the dialog open and shows the message.
 */
export function FormDialog({
  title,
  description,
  triggerLabel,
  triggerIcon,
  triggerVariant = "primary",
  hideTrigger,
  defaultOpen = false,
  closeHref,
  action,
  submitLabel = "Save",
  size = "md",
  footerExtra,
  children,
}: {
  title: string;
  description?: string;
  triggerLabel?: ReactNode;
  /** Defaults to a plus icon for "+ …" labels; icon-only on mobile. */
  triggerIcon?: ReactNode;
  triggerVariant?: "primary" | "secondary" | "outline" | "ghost";
  hideTrigger?: boolean;
  defaultOpen?: boolean;
  /** When set, closing navigates here (used for URL-driven edit dialogs). */
  closeHref?: string;
  action: (formData: FormData) => Promise<unknown>;
  submitLabel?: string;
  size?: "sm" | "md" | "lg" | "xl";
  footerExtra?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const formId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [formKey, setFormKey] = useState(0);

  function close() {
    setOpen(false);
    setError(null);
    if (closeHref) router.replace(closeHref, { scroll: false });
  }

  async function submit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      await action(formData);
      setFormKey((k) => k + 1);
      close();
    } catch (e) {
      unstable_rethrow(e);
      setError(e instanceof Error ? e.message : "Could not save. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const rawLabel = triggerLabel ?? title;
  const isAddLabel = typeof rawLabel === "string" && rawLabel.startsWith("+");
  const label = isAddLabel ? rawLabel.replace(/^\+\s*/, "") : rawLabel;
  const icon = triggerIcon ?? (isAddLabel ? <IconPlus /> : undefined);

  return (
    <>
      {hideTrigger ? null : (
        <Button type="button" variant={triggerVariant} icon={icon} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <Modal
        open={open}
        onClose={close}
        title={title}
        description={description}
        size={size}
        footer={
          <>
            {footerExtra ? <div className="mr-auto">{footerExtra}</div> : null}
            <Button type="button" variant="ghost" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form={formId} disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </>
        }
      >
        <form
          key={formKey}
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) void submit(new FormData(e.currentTarget));
          }}
          className="space-y-3"
        >
          {children}
          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
            >
              {error}
            </p>
          ) : null}
        </form>
      </Modal>
    </>
  );
}
