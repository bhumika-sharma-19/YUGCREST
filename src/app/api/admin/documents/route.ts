import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import {
  createDocumentSchema,
  documentsQuerySchema,
} from "@/lib/documents/schema";
import {
  createDocument,
  DocumentServiceError,
  listDocuments,
} from "@/lib/documents/service";
import { parseInput } from "@/lib/validation";

const DOCUMENT_READ_PERMISSIONS = [
  "clients.read",
  "projects.read",
  "contracts.read",
  "tasks.read",
  "finance.read",
  "marketing.read",
  "settings.read",
] as const;

const DOCUMENT_WRITE_PERMISSIONS = [
  "clients.create",
  "projects.create",
  "contracts.create",
  "tasks.create",
  "finance.create",
  "marketing.create",
  "settings.manage",
] as const;

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (!hasAnyPermission(authResult.context, DOCUMENT_READ_PERMISSIONS)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: document access permission required." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(documentsQuerySchema, {
    search: searchParams.get("search") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    clientId: searchParams.get("clientId") ?? undefined,
    projectId: searchParams.get("projectId") ?? undefined,
    contractId: searchParams.get("contractId") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  try {
    const data = await listDocuments(parsed.data, authResult.context);
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    if (error instanceof DocumentServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to list documents:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to load documents." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (!hasAnyPermission(authResult.context, DOCUMENT_WRITE_PERMISSIONS)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: document upload permission required." },
      { status: 403 }
    );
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

  const parsed = parseInput(createDocumentSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const document = await createDocument(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, document }, { status: 201 });
  } catch (error) {
    if (error instanceof DocumentServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create document:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to save document." },
      { status: 500 }
    );
  }
}
