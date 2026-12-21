import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  createSeoAuditItem,
  createSeoItemSchema,
  listSeoAuditItems,
  updateSeoAuditItem,
  updateSeoItemSchema,
} from "@/lib/marketing/seo";
import {
  isForeignKeyConstraintError,
  isRecordNotFoundError,
} from "@/lib/prisma-errors";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("marketing.read");
  if (!authResult.ok) return authResult.response;

  const url = new URL(request.url);
  const clientId = url.searchParams.get("clientId") || undefined;
  const items = await listSeoAuditItems(clientId);
  return NextResponse.json({ ok: true, items });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("marketing.create");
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

  const parsed = parseInput(createSeoItemSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
  try {
    const item = await createSeoAuditItem(parsed.data, authResult.context, ipAddress);
    return NextResponse.json({ ok: true, item }, { status: 201 });
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      return NextResponse.json(
        { ok: false, error: "Selected client or campaign does not exist." },
        { status: 400 }
      );
    }
    console.error("Failed to create SEO audit item:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create SEO audit item." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  await connection();
  const authResult = await requireApiPermission("marketing.update");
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

  const parsed = parseInput(updateSeoItemSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
  try {
    const item = await updateSeoAuditItem(parsed.data, authResult.context, ipAddress);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return NextResponse.json(
        { ok: false, error: "SEO audit item not found." },
        { status: 404 }
      );
    }
    console.error("Failed to update SEO audit item:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update SEO audit item." },
      { status: 500 }
    );
  }
}
