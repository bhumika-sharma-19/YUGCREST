import { timingSafeEqual } from "node:crypto";
import { connection, NextResponse } from "next/server";
import { runAutomationRule } from "@/lib/automations/service";

function verifyBearerToken(authHeader: string | null, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  if (!authHeader || authHeader.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected));
}

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!secret || !verifyBearerToken(authHeader, secret)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const results = await runAutomationRule("all", null);
  return NextResponse.json({ ok: true, results });
}
