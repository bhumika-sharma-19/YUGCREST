import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  createProjectSchema,
  projectsQuerySchema,
} from "@/lib/projects/schema";
import {
  createProject,
  listProjects,
  ProjectServiceError,
} from "@/lib/projects/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("projects.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(projectsQuerySchema, {
    search: searchParams.get("search") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    priority: searchParams.get("priority") ?? undefined,
    clientId: searchParams.get("clientId") ?? undefined,
    managerId: searchParams.get("managerId") ?? undefined,
    includeArchived: searchParams.get("includeArchived") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listProjects(parsed.data, authResult.context);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("projects.create");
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

  const parsed = parseInput(createProjectSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const project = await createProject(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch (error) {
    if (error instanceof ProjectServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create project:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create project." },
      { status: 500 }
    );
  }
}
