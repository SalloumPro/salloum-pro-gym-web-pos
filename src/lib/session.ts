import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PERMISSIONS, type PermissionCode } from "@/lib/permissions";
import { bindTenantPrisma } from "@/lib/prisma";

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id || !session.user.accountId) {
    redirect("/login");
  }
  await bindTenantPrisma(session.user.accountId);
  return session;
}

export async function requirePermission(code: PermissionCode) {
  const session = await requireSession();
  const role = session.user.role;
  const isAdmin =
    role === "ADMIN" || role === "PLATFORM_ADMIN" || session.user.isPlatform;

  if (isAdmin) return session;

  if (!session.user.permissions.includes(code)) {
    redirect("/app/home?error=forbidden");
  }
  return session;
}

export function canAccess(
  session: {
    user: { role: string; isPlatform: boolean; permissions: string[] };
  },
  code: PermissionCode,
) {
  if (session.user.isPlatform || session.user.role === "ADMIN" || session.user.role === "PLATFORM_ADMIN") {
    return true;
  }
  if (code === PERMISSIONS.manageAccounts) {
    return session.user.isPlatform || session.user.permissions.includes(code);
  }
  return session.user.permissions.includes(code);
}
