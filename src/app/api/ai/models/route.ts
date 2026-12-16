import { connection, NextResponse } from "next/server";
import { listAiGatewayModels } from "@/lib/ai";
import { requireApiSession } from "@/lib/auth/rbac";

export async function GET() {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  try {
    const { status, models } = await listAiGatewayModels();
    const enabled = models.filter((model) => model.enabled);

    return NextResponse.json(
      {
        ok: status >= 200 && status < 300,
        status,
        totalModels: models.length,
        enabledCount: enabled.length,
        sampleModels: models.slice(0, 5).map((model) => ({
          id: model.id,
          enabled: model.enabled ?? false,
          unavailable_reason: model.unavailable_reason ?? null,
        })),
      },
      { status: status >= 200 && status < 300 ? 200 : status }
    );
  } catch (error) {
    const isProd = process.env.NODE_ENV === "production";
    const message =
      !isProd && error instanceof Error ? error.message : "AI Gateway unavailable";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
