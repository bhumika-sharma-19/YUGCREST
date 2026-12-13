import { createNeonAuth } from "@neon/auth/next/server";
import { getAuthEnv } from "@/lib/env";

const authEnv = getAuthEnv();

/**
 * Server-side Neon Auth (Managed Better Auth) instance for session checks,
 * API proxy handling, and route middleware protection.
 */
export const auth = createNeonAuth({
  baseUrl: authEnv.baseUrl,
  cookies: {
    secret: authEnv.cookieSecret,
  },
});
