import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  createPackageSchema,
  packagesQuerySchema,
} from "@/lib/catalog/schema";
import {
  CatalogServiceError,
  createPackage,
  listPackages,
} from "@/lib/catalog/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("packages.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(packagesQuerySchema, {
    search: searchParams.get("search") ?? undefined,
    serviceId: searchParams.get("serviceId") ?? undefined,
    billingFrequency: searchParams.get("billingFrequency") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    includeArchived: searchParams.get("includeArchived") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listPackages(parsed.data);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("packages.create");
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

  const parsed = parseInput(createPackageSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const pkg = await createPackage(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, package: pkg }, { status: 201 });
  } catch (error) {
    if (error instanceof CatalogServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create package:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create package." },
      { status: 500 }
    );
  }
}
