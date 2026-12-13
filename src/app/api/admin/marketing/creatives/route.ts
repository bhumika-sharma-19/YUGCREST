import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  createCreative,
  CreativeServiceError,
  listCreatives,
} from "@/lib/marketing/creatives";
import {
  createCreativeSchema,
  creativesQuerySchema,
} from "@/lib/marketing/schema";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("marketing.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(creativesQuerySchema, {
    search: searchParams.get("search") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    creativeType: searchParams.get("creativeType") ?? undefined,
    platform: searchParams.get("platform") ?? undefined,
    clientId: searchParams.get("clientId") ?? undefined,
    campaignId: searchParams.get("campaignId") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listCreatives(parsed.data);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("marketing.create");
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

  const parsed = parseInput(createCreativeSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const creative = await createCreative(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, creative }, { status: 201 });
  } catch (error) {
    if (error instanceof CreativeServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create creative:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create creative asset." },
      { status: 500 }
    );
  }
}
