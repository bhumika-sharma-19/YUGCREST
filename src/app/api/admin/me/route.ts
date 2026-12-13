import { connection, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/rbac";

export async function GET() {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  const { user, permissions } = authResult.context;
  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      employee: user.employee,
    },
    permissions: Array.from(permissions),
  });
}
