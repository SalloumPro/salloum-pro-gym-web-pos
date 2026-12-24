export function money(value: number | string | { toString(): string }, digits = 2) {
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(n)) return "—";
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function isBalancePayOffReceipt(notes?: string | null, itemSku?: string | null) {
  return notes === "Balance pay off" || itemSku === "PAYOFF";
}

export function formatPaymentMethod(method: string, notes?: string | null) {
  if (isBalancePayOffReceipt(notes) || method === "PAY_OFF") return "Pay Off";
  switch (method) {
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "CASH":
      return "Cash";
    case "CREDIT":
      return "Credit";
    case "WISH":
      return "Wish";
    case "CARD":
      return "Card";
    case "MIXED":
      return "Mixed";
    case "OTHER":
      return "Other";
    default:
      return method;
  }
}

export function formatDate(value?: Date | string | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatDateTime(value?: Date | string | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Row tint for customer/subscription expiry status. */
export function contrastTextColor(hex: string): "#111827" | "#ffffff" {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#111827";
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.36 ? "#111827" : "#ffffff";
}

/** Live membership: unexpired duration plan, or session plan with sessions left. */
export function hasLiveMembership(c: {
  isUnsubscribed: boolean;
  subscriptionExpiryDate: Date | null;
  subscriptionSessionsLeft?: number | null;
}, now = new Date()) {
  if (c.isUnsubscribed) return false;
  if (c.subscriptionSessionsLeft != null) return c.subscriptionSessionsLeft > 0;
  return c.subscriptionExpiryDate != null && c.subscriptionExpiryDate >= now;
}

export function membershipExpiryLabel(c: {
  subscriptionExpiryDate: Date | string | null;
  subscriptionSessionsLeft?: number | null;
}) {
  if (c.subscriptionSessionsLeft != null) {
    const n = c.subscriptionSessionsLeft;
    return `${n} session${n === 1 ? "" : "s"} left`;
  }
  return formatDate(c.subscriptionExpiryDate);
}

export function subscriptionStatusRowClass(input: {
  expiryDate?: Date | string | null;
  isUnsubscribed?: boolean;
  subscriptionName?: string | null;
  currentSubscriptionId?: string | null;
  nearExpiryDays?: number;
  /** Set for session-based plans; status then follows remaining sessions. */
  sessionsLeft?: number | null;
}) {
  const {
    expiryDate,
    isUnsubscribed = false,
    subscriptionName = null,
    currentSubscriptionId = null,
    nearExpiryDays = 7,
    sessionsLeft = null,
  } = input;

  const neverSubscribed =
    !subscriptionName && !currentSubscriptionId && (expiryDate == null || expiryDate === "");
  if (neverSubscribed || isUnsubscribed) {
    return "bg-[var(--sub-color-unsubscribed,#e5e7eb)] [&_td]:!text-[var(--sub-fg-unsubscribed,#111827)] hover:brightness-95";
  }

  if (sessionsLeft != null) {
    if (sessionsLeft <= 0) {
      return "bg-[var(--sub-color-expired,#fecaca)] [&_td]:!text-[var(--sub-fg-expired,#111827)] hover:brightness-95";
    }
    if (sessionsLeft <= 2) {
      return "bg-[var(--sub-color-near,#fef9c3)] [&_td]:!text-[var(--sub-fg-near,#111827)] hover:brightness-95";
    }
    return "bg-[var(--sub-color-subscribed,#dcfce7)] [&_td]:!text-[var(--sub-fg-subscribed,#111827)] hover:brightness-95";
  }

  const now = new Date();
  const expiry =
    expiryDate == null || expiryDate === ""
      ? null
      : expiryDate instanceof Date
        ? expiryDate
        : new Date(expiryDate);
  const nearCutoff = new Date(now.getTime() + nearExpiryDays * 24 * 60 * 60 * 1000);

  if (!expiry || Number.isNaN(expiry.getTime()) || expiry < now) {
    return "bg-[var(--sub-color-expired,#fecaca)] [&_td]:!text-[var(--sub-fg-expired,#111827)] hover:brightness-95";
  }
  if (expiry <= nearCutoff) {
    return "bg-[var(--sub-color-near,#fef9c3)] [&_td]:!text-[var(--sub-fg-near,#111827)] hover:brightness-95";
  }
  return "bg-[var(--sub-color-subscribed,#dcfce7)] [&_td]:!text-[var(--sub-fg-subscribed,#111827)] hover:brightness-95";
}
