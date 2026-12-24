import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { getAccountFeatures } from "@/lib/account-features";
import { contrastTextColor } from "@/lib/format";
import { grantedPermissionCodes } from "@/lib/permissions";
import { requireSession } from "@/lib/session";
import { SignOutButton } from "./sign-out-button";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const features = await getAccountFeatures(session.user.accountId);

  const themeVars = {
    "--sub-color-expired": features.subscriptionColorExpired,
    "--sub-fg-expired": contrastTextColor(features.subscriptionColorExpired),
    "--sub-color-near": features.subscriptionColorNearExpiry,
    "--sub-fg-near": contrastTextColor(features.subscriptionColorNearExpiry),
    "--sub-color-unsubscribed": features.subscriptionColorUnsubscribed,
    "--sub-fg-unsubscribed": contrastTextColor(features.subscriptionColorUnsubscribed),
    "--sub-color-subscribed": features.subscriptionColorSubscribed,
    "--sub-fg-subscribed": contrastTextColor(features.subscriptionColorSubscribed),
  } as CSSProperties;

  return (
    <div style={themeVars}>
      <AppSidebar
        accountName={session.user.accountName}
        displayName={session.user.name ?? session.user.username}
        isPlatform={session.user.isPlatform}
        permissions={grantedPermissionCodes(session.user)}
        signOutSlot={
          <SignOutButton
            variant="ghost"
            className="mt-2 [&_button]:border [&_button]:border-[var(--line)] [&_button]:hover:border-[var(--danger)]/50 [&_button]:hover:bg-[var(--danger-soft)] [&_button]:hover:text-[var(--danger)] lg:collapsed:[&_button]:px-0"
          />
        }
      >
        {children}
      </AppSidebar>
    </div>
  );
}
