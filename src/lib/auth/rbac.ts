import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  getInternalAuthState,
  type InternalSessionContext,
} from "@/lib/auth/session";

/**
 * Checks whether an authenticated internal user holds a specific RBAC permission.
 * The `owner` role always has complete access across all modules per PRD §3.
 */
export function hasPermission(
  context: InternalSessionContext,
  permissionKey: string
): boolean {
  if (context.user.role.slug === "owner") {
    return true;
  }
  return context.permissions.has(permissionKey);
}

/**
 * Checks whether an authenticated internal user holds at least one of the given permissions.
 */
export function hasAnyPermission(
  context: InternalSessionContext,
  permissionKeys: readonly string[]
): boolean {
  if (context.user.role.slug === "owner") {
    return true;
  }
  return permissionKeys.some((key) => context.permissions.has(key));
}

/**
 * Server Component / Server Action guard requiring an active internal user session.
 * Redirects unauthenticated or unprovisioned callers to `/login`.
 */
export async function requireAdminSession(): Promise<InternalSessionContext> {
  const state = await getInternalAuthState();
  if (state.status !== "authenticated") {
    redirect("/login");
  }
  return state.context;
}

/**
 * Server Component / Server Action guard requiring a specific RBAC permission.
 * Redirects to `/admin/forbidden` when authenticated without required access.
 */
export async function requirePermission(
  permissionKey: string
): Promise<InternalSessionContext> {
  const context = await requireAdminSession();
  if (!hasPermission(context, permissionKey)) {
    redirect("/admin/forbidden");
  }
  return context;
}

export type ApiAuthResult =
  | { ok: true; context: InternalSessionContext }
  | { ok: false; response: NextResponse };

/**
 * API Route Handler guard requiring an active internal user session.
 * Returns `401 Unauthorized` when signed out and `403 Forbidden` when unprovisioned.
 */
export async function requireApiSession(): Promise<ApiAuthResult> {
  const state = await getInternalAuthState();

  if (state.status === "unauthenticated") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  if (state.status === "forbidden") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Forbidden: internal staff access required" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, context: state.context };
}

/**
 * API Route Handler guard requiring both an active internal session and a specific permission.
 */
export async function requireApiPermission(
  permissionKey: string
): Promise<ApiAuthResult> {
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult;
  }

  if (!hasPermission(authResult.context, permissionKey)) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: `Forbidden: missing permission '${permissionKey}'` },
        { status: 403 }
      ),
    };
  }

  return authResult;
}
