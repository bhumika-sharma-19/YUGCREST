import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getPostgresEnv } from "@/lib/env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

/**
 * Normalizes legacy pg-connection-string SSL aliases (`prefer`, `require`, `verify-ca`)
 * to `verify-full` so pg v8/pg-connection-string does not emit a Node SecurityWarning
 * during Next.js Server Component rendering while keeping strict TLS verification.
 */
function normalizeConnectionString(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const sslMode = url.searchParams.get("sslmode")?.toLowerCase();
    const useLibpqCompat = url.searchParams.get("uselibpqcompat") === "true";

    if (
      !useLibpqCompat &&
      (sslMode === "prefer" || sslMode === "require" || sslMode === "verify-ca")
    ) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
  } catch {
    // Fall back to raw connection string if URL parsing fails.
  }
  return rawUrl;
}

function createPool(): Pool {
  const { databaseUrl } = getPostgresEnv();
  return new Pool({
    connectionString: normalizeConnectionString(databaseUrl),
    max: process.env.VERCEL ? 5 : 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  });
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const pool = globalForPrisma.pgPool ?? createPool();
    globalForPrisma.pgPool = pool;

    const adapter = new PrismaPg(pool);
    globalForPrisma.prisma = new PrismaClient({
      adapter,
      log:
        process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

/**
 * Lazily initialized Prisma client singleton backed by node-postgres Pool + @prisma/adapter-pg.
 * Defers DATABASE_URL validation until first query so frontend preview builds succeed
 * without backend env variables configured.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
