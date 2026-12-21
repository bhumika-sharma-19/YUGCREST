import { createRealtime } from "@neon/realtime/server";
import { getPostgresEnv, getRealtimeEnv } from "@/lib/env";

type AppRealtimeServer = ReturnType<typeof createRealtime>;

const globalForRealtime = globalThis as unknown as {
  neonRealtime: AppRealtimeServer | undefined;
};

function deriveDatabaseName(connectionString: string): string {
  const url = new URL(connectionString);
  const name = url.pathname.replace(/^\/+/, "");
  return name ? decodeURIComponent(name) : "neondb";
}

/**
 * Server-side Neon Realtime instance used to seal authorized SQL queries.
 * Derives `db` from DATABASE_URL so the two cannot drift out of sync.
 */
export function getRealtimeServer(): AppRealtimeServer {
  if (!globalForRealtime.neonRealtime) {
    const { databaseUrl } = getPostgresEnv();
    const { secret } = getRealtimeEnv();

    globalForRealtime.neonRealtime = createRealtime({
      secret,
      db: deriveDatabaseName(databaseUrl),
    });
  }

  return globalForRealtime.neonRealtime;
}

/**
 * Public WebSocket endpoint URL for browser Realtime clients.
 */
export function getRealtimeEndpointUrl(): string {
  return getRealtimeEnv().url;
}
