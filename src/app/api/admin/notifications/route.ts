import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth/rbac";
import {
  listUserNotifications,
  markUserNotificationsRead,
} from "@/lib/settings/service";
import { parseInput } from "@/lib/validation";

const markReadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  const items = await listUserNotifications(authResult.context.user.id);
  return NextResponse.json({ ok: true, items });
}

export async function PATCH(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(markReadSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400 }
    );
  }

  if (!parsed.data.markAll && !parsed.data.notificationId) {
    return NextResponse.json(
      { ok: false, error: "Specify notificationId or markAll: true" },
      { status: 400 }
    );
  }

  const result = await markUserNotificationsRead(
    authResult.context.user.id,
    parsed.data.markAll ? undefined : parsed.data.notificationId
  );

  return NextResponse.json({ ok: true, ...result });
}
