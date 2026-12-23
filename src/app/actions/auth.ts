"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { masterPrisma as prisma } from "@/lib/prisma";

export async function loginAction(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = String(formData.get("callbackUrl") ?? "/app/home");

  if (username) {
    const user = await prisma.user.findFirst({
      where: {
        username,
        isDeleted: false,
        isActive: true,
        account: { isDeleted: false },
      },
      select: {
        account: { select: { expiresAt: true, isActive: true } },
      },
    });
    if (user?.account.expiresAt && user.account.expiresAt < new Date()) {
      return { error: "This account has expired. Please contact Salloum to renew." };
    }
  }

  try {
    await signIn("credentials", {
      username,
      password,
      redirectTo: callbackUrl || "/app/home",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid username or password." };
    }
    throw error;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
