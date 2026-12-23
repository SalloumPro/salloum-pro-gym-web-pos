import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    accountId: string;
    accountSlug: string;
    accountName: string;
    isPlatform: boolean;
    role: string;
    username: string;
    permissions: string[];
  }

  interface Session {
    user: {
      id: string;
      accountId: string;
      accountSlug: string;
      accountName: string;
      isPlatform: boolean;
      role: string;
      username: string;
      permissions: string[];
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    accountId?: string;
    accountSlug?: string;
    accountName?: string;
    isPlatform?: boolean;
    role?: string;
    username?: string;
    permissions?: string[];
  }
}
