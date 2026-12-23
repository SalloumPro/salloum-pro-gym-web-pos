import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { masterPrisma as prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { username, password } = parsed.data;

        const user = await prisma.user.findFirst({
          where: {
            username: username.toLowerCase(),
            isDeleted: false,
            isActive: true,
            account: {
              isDeleted: false,
              isActive: true,
            },
          },
          include: {
            account: true,
            permissions: {
              where: { isDeleted: false },
              include: { permission: true },
            },
          },
        });
        if (!user) return null;

        if (user.account.expiresAt && user.account.expiresAt < new Date()) {
          return null;
        }

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        const permissionCodes = user.permissions
          .map((p) => p.permission.code)
          .filter(Boolean);

        return {
          id: user.id,
          name: user.displayName,
          email: user.email ?? undefined,
          accountId: user.account.id,
          accountSlug: user.account.slug,
          accountName: user.account.name,
          isPlatform: user.account.isPlatform,
          role: user.role,
          username: user.username,
          permissions: permissionCodes,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id!;
        token.accountId = user.accountId;
        token.accountSlug = user.accountSlug;
        token.accountName = user.accountName;
        token.isPlatform = user.isPlatform;
        token.role = user.role;
        token.username = user.username;
        token.permissions = user.permissions;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.userId as string;
      session.user.accountId = token.accountId as string;
      session.user.accountSlug = token.accountSlug as string;
      session.user.accountName = token.accountName as string;
      session.user.isPlatform = Boolean(token.isPlatform);
      session.user.role = token.role as string;
      session.user.username = token.username as string;
      session.user.permissions = (token.permissions as string[]) ?? [];
      return session;
    },
  },
});
