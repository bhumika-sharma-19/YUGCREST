import { connection, NextResponse } from "next/server";
import {
  hasAnyPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import {
  CreativeServiceError,
  deleteCreative,
  updateCreative,
} from "@/lib/marketing/creatives";
import { updateCreativeSchema } from "@/lib/marketing/schema";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("marketing.update");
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

  const parsed = parseInput(updateCreativeSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const creative = await updateCreative(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, creative });
  } catch (error) {
    if (error instanceof CreativeServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update creative:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update creative asset." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, [
      "marketing.archive",
      "marketing.update",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: marketing write permission required." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    await deleteCreative(id, authResult.context, { ipAddress });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CreativeServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to delete creative:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to delete creative asset." },
      { status: 500 }
    );
  }
}
