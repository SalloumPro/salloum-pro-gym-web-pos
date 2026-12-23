import { AsyncLocalStorage } from "async_hooks";
import { PrismaClient } from "@prisma/client";
import { decryptPassword } from "@/lib/password-vault";

const globalForPrisma = globalThis as unknown as {
  masterPrisma?: PrismaClient;
  tenantPrismaClients?: Map<string, PrismaClient>;
  accountDbUrlCache?: Map<string, { url: string | null; expiresAt: number }>;
};

const prismaLog: ("error" | "warn")[] =
  process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"];

/**
 * The default/master database (DATABASE_URL) created with the website.
 * Always used for platform administration, account lookup, and authentication,
 * and as the fallback for any tenant account without a custom connection string.
 */
export const masterPrisma: PrismaClient =
  globalForPrisma.masterPrisma ??
  new PrismaClient({
    log: prismaLog,
  });

const tenantClients: Map<string, PrismaClient> =
  globalForPrisma.tenantPrismaClients ?? new Map<string, PrismaClient>();

const accountDbUrlCache: Map<string, { url: string | null; expiresAt: number }> =
  globalForPrisma.accountDbUrlCache ?? new Map();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.masterPrisma = masterPrisma;
  globalForPrisma.tenantPrismaClients = tenantClients;
  globalForPrisma.accountDbUrlCache = accountDbUrlCache;
}

const DB_URL_CACHE_TTL_MS = 30_000;

export function decryptDatabaseUrl(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const trimmed = stored.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("postgresql://") || trimmed.startsWith("postgres://")) {
    return trimmed;
  }
  const decrypted = decryptPassword(trimmed);
  return decrypted ? decrypted.trim() || null : null;
}

export function invalidateTenantPrismaCache(accountId?: string) {
  if (accountId) {
    accountDbUrlCache.delete(accountId);
  } else {
    accountDbUrlCache.clear();
  }
}

export async function getPrismaForAccount(accountId: string): Promise<PrismaClient> {
  if (!accountId) return masterPrisma;

  const now = Date.now();
  const cached = accountDbUrlCache.get(accountId);
  let url: string | null;

  if (cached && cached.expiresAt > now) {
    url = cached.url;
  } else {
    const account = await masterPrisma.account.findUnique({
      where: { id: accountId },
      select: { databaseUrl: true },
    });
    url = decryptDatabaseUrl(account?.databaseUrl);
    accountDbUrlCache.set(accountId, { url, expiresAt: now + DB_URL_CACHE_TTL_MS });
  }

  if (!url || url === process.env.DATABASE_URL) {
    return masterPrisma;
  }

  let client = tenantClients.get(url);
  if (!client) {
    client = new PrismaClient({
      datasources: { db: { url } },
      log: prismaLog,
    });
    tenantClients.set(url, client);
  }
  return client;
}

const tenantPrismaStorage = new AsyncLocalStorage<PrismaClient>();

/**
 * Binds `prisma` for the remainder of the current async request context
 * to the tenant account's configured database (or the default database if none).
 */
export async function bindTenantPrisma(accountId: string): Promise<PrismaClient> {
  const client = await getPrismaForAccount(accountId);
  tenantPrismaStorage.enterWith(client);
  return client;
}

/**
 * Request-aware Prisma client. Routes to the active tenant's database when
 * bound via `bindTenantPrisma`, otherwise falls back to the default database.
 */
export const prisma: PrismaClient = new Proxy(masterPrisma, {
  get(_target, prop) {
    const active = tenantPrismaStorage.getStore() ?? masterPrisma;
    const value = Reflect.get(active, prop, active);
    return typeof value === "function" ? value.bind(active) : value;
  },
});
