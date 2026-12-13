import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/rbac";
import { listAuditLogs } from "@/lib/settings/service";
import { paginationQuerySchema, parseInput } from "@/lib/validation";

const auditQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().trim().max(64).optional(),
  action: z.string().trim().max(64).optional(),
});

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("settings.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(auditQuerySchema, {
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
    entityType: searchParams.get("entityType") ?? undefined,
    action: searchParams.get("action") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400 }
    );
  }

  const data = await listAuditLogs(parsed.data);
  return NextResponse.json({ ok: true, ...data });
}
