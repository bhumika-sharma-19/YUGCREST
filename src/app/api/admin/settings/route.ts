import { connection, NextResponse } from "next/server";
import { z } from "zod";
import {
  hasPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import {
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
} from "@/lib/workflows/notifications";
import { listAgencySettings, updateAgencySetting } from "@/lib/workflows/settings";
import { parseInput } from "@/lib/validation";

const updateNotificationPrefsSchema = z.object({
  kind: z.literal("notification_preferences"),
  preferences: z.object({
    crm: z.boolean().optional(),
    onboarding: z.boolean().optional(),
    delivery: z.boolean().optional(),
    approvals: z.boolean().optional(),
    finance: z.boolean().optional(),
    automations: z.boolean().optional(),
    inAppEnabled: z.boolean().optional(),
  }),
});

const updateAgencySettingSchema = z.object({
  kind: z.literal("agency_setting"),
  key: z.enum([
    "require_signed_contract_for_project",
    "auto_assign_website_enquiries",
  ]),
  value: z.record(z.string(), z.unknown()),
});

const patchSettingsSchema = z.discriminatedUnion("kind", [
  updateNotificationPrefsSchema,
  updateAgencySettingSchema,
]);

export async function GET() {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) return authResult.response;

  const canReadSettings = hasPermission(authResult.context, "settings.read");
  const canManage = hasPermission(authResult.context, "settings.manage");
  const [preferences, agencySettings] = await Promise.all([
    getUserNotificationPreferences(authResult.context.user.id),
    canReadSettings && canManage ? listAgencySettings() : Promise.resolve([]),
  ]);

  return NextResponse.json({
    ok: true,
    preferences,
    agencySettings,
    canManageSettings: canManage,
  });
}

export async function PATCH(request: Request) {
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

  const parsed = parseInput(patchSettingsSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  if (parsed.data.kind === "notification_preferences") {
    const preferences = await updateUserNotificationPreferences(
      authResult.context.user.id,
      parsed.data.preferences
    );
    return NextResponse.json({ ok: true, preferences });
  }

  if (!hasPermission(authResult.context, "settings.manage")) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: requires settings.manage permission" },
      { status: 403 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
  await updateAgencySetting(
    parsed.data.key,
    parsed.data.value,
    authResult.context.user.id,
    ipAddress
  );
  const agencySettings = await listAgencySettings();
  return NextResponse.json({ ok: true, agencySettings });
}
