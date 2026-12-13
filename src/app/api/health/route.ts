import { connection, NextResponse } from "next/server";
import { db } from "@/lib/db";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET() {
  await connection();
  const isProd = process.env.NODE_ENV === "production";

  try {
    const result = await db.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    return NextResponse.json(
      {
        ok: true,
        database: "connected",
        result: result[0]?.ok ?? 1,
        ...(isProd ? {} : { branch: process.env.NEON_BRANCH ?? null }),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database error";
    return NextResponse.json(
      {
        ok: false,
        database: "error",
        ...(isProd ? {} : { error: message }),
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
