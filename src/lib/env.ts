import { parseEnv } from "@neon/env";
import neonConfig from "../../neon";

/**
 * Validated Neon Postgres configuration for runtime queries (pooled connection).
 */
export function getPostgresEnv() {
  const env = parseEnv(neonConfig, ["DATABASE_URL"]);
  return env.postgres;
}

/**
 * Validated Neon Auth configuration including the Next.js session cookie secret.
 */
export function getAuthEnv() {
  const env = parseEnv(neonConfig, ["NEON_AUTH_BASE_URL", "NEON_AUTH_JWKS_URL"]);
  const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!cookieSecret || cookieSecret.length < 32) {
    throw new Error(
      "NEON_AUTH_COOKIE_SECRET must be set and at least 32 characters long."
    );
  }

  return {
    ...env.auth,
    cookieSecret,
  };
}

/**
 * Validated Neon AI Gateway configuration for branch-scoped LLM calls.
 */
export function getAiGatewayEnv() {
  const env = parseEnv(neonConfig, [
    "NEON_AI_GATEWAY_BASE_URL",
    "NEON_AI_GATEWAY_TOKEN",
  ]);
  return env.aiGateway;
}

/**
 * Validated Neon Realtime configuration for sealing live queries on the server.
 * Never expose `secret` to browser code.
 */
export function getRealtimeEnv() {
  const env = parseEnv(neonConfig, [
    "NEON_REALTIME_URL",
    "NEON_REALTIME_SECRET",
  ]);
  return env.realtime;
}
