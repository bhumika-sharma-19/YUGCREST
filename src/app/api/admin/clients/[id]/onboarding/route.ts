import { connection, NextResponse } from "next/server";
import { z } from "zod";
import {
  hasAnyPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import {
  getClientOnboarding,
  OnboardingServiceError,
  overrideOnboardingAndCreateProject,
  toggleOnboardingItem,
} from "@/lib/onboarding/service";
import { parseInput } from "@/lib/validation";

const onboardingPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_item"),
    itemId: z.string().trim().min(1),
    isCompleted: z.boolean(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
  }),
  z.object({
    action: z.literal("override_project"),
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a short audit reason (at least 5 characters).")
      .max(500),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("clients.read");
  if (!authResult.ok) return authResult.response;

  const { id } = await context.params;
  const onboarding = await getClientOnboarding(id);
  if (!onboarding) {
    return NextResponse.json(
      { ok: false, error: "Client onboarding not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, onboarding });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) return authResult.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(onboardingPatchSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    if (parsed.data.action === "override_project") {
      if (
        authResult.context.user.role.slug !== "owner" &&
        authResult.context.user.role.slug !== "admin" &&
        !hasAnyPermission(authResult.context, ["clients.manage", "projects.manage"])
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Forbidden: only Owner, Admin, or Manager can override onboarding prerequisites.",
          },
          { status: 403 }
        );
      }

      const res = await overrideOnboardingAndCreateProject(
        id,
        parsed.data.reason,
        authResult.context,
        { ipAddress }
      );
      return NextResponse.json({ ok: true, ...res });
    }

    if (!hasAnyPermission(authResult.context, ["clients.update", "clients.manage"])) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: missing permission 'clients.update'" },
        { status: 403 }
      );
    }

    const res = await toggleOnboardingItem(
      id,
      parsed.data.itemId,
      {
        isCompleted: parsed.data.isCompleted,
        assigneeId: parsed.data.assigneeId,
      },
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, ...res });
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    throw error;
  }
}
