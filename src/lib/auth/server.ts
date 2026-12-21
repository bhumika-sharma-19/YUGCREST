import { createNeonAuth, type NeonAuth } from "@neon/auth/next/server";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthEnv } from "@/lib/env";

type MiddlewareConfig = Parameters<NeonAuth["middleware"]>[0];
type AuthHandlerMap = ReturnType<NeonAuth["handler"]>;
type AuthRouteContext = { params: Promise<{ path: string[] }> };

const globalForAuth = globalThis as unknown as {
  neonAuth: NeonAuth | undefined;
};

function isAuthEnvConfigured(): boolean {
  return Boolean(
    process.env.NEON_AUTH_BASE_URL &&
      process.env.NEON_AUTH_JWKS_URL &&
      process.env.NEON_AUTH_COOKIE_SECRET &&
      process.env.NEON_AUTH_COOKIE_SECRET.length >= 32
  );
}

function getAuthInstance(): NeonAuth {
  if (!globalForAuth.neonAuth) {
    const authEnv = getAuthEnv();
    globalForAuth.neonAuth = createNeonAuth({
      baseUrl: authEnv.baseUrl,
      cookies: {
        secret: authEnv.cookieSecret,
      },
    });
  }
  return globalForAuth.neonAuth;
}

function createLazyHandler(method: keyof AuthHandlerMap) {
  return async (request: Request, context: AuthRouteContext) => {
    if (!isAuthEnvConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Authentication is not configured in this environment.",
        },
        { status: 503 }
      );
    }
    return getAuthInstance().handler()[method](request, context);
  };
}

function matchesPublicRoute(
  pathname: string,
  publicRoutes: readonly string[]
): boolean {
  if (publicRoutes.includes(pathname)) return true;
  if (pathname.startsWith("/_next/") || pathname.startsWith("/api/auth")) {
    return true;
  }
  return false;
}

/**
 * Lazily initialized server-side Neon Auth (Managed Better Auth) instance.
 * Defers env validation until request time so frontend preview builds succeed
 * even when backend env variables are not configured yet.
 */
export const auth: NeonAuth = new Proxy({} as NeonAuth, {
  get(_target, prop) {
    if (prop === "handler") {
      return (): AuthHandlerMap => ({
        GET: createLazyHandler("GET"),
        POST: createLazyHandler("POST"),
        PUT: createLazyHandler("PUT"),
        PATCH: createLazyHandler("PATCH"),
        DELETE: createLazyHandler("DELETE"),
      });
    }

    if (prop === "middleware") {
      let cachedMiddleware: ReturnType<NeonAuth["middleware"]> | undefined;

      return (middlewareConfig?: MiddlewareConfig) => {
        const loginUrl = middlewareConfig?.loginUrl ?? "/login";
        const publicRoutes = middlewareConfig?.publicRoutes ?? [];

        return async (request: NextRequest) => {
          if (!isAuthEnvConfigured()) {
            const { pathname } = request.nextUrl;
            if (matchesPublicRoute(pathname, publicRoutes)) {
              return NextResponse.next();
            }
            if (pathname.startsWith("/api/")) {
              return NextResponse.json(
                {
                  ok: false,
                  error:
                    "Authentication is not configured in this environment.",
                },
                { status: 503 }
              );
            }
            return NextResponse.redirect(new URL(loginUrl, request.url));
          }

          if (!cachedMiddleware) {
            cachedMiddleware = getAuthInstance().middleware(middlewareConfig);
          }
          return cachedMiddleware(request);
        };
      };
    }

    const instance = getAuthInstance();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
