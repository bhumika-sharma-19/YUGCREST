import { connection, NextResponse } from "next/server";
import { rawSql } from "@neon/realtime/server";
import { requireApiSession } from "@/lib/auth/rbac";
import {
  getRealtimeEndpointUrl,
  getRealtimeServer,
} from "@/lib/realtime/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export interface LiveNotificationRow {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "REMINDER" | "WARNING" | "ACTION_REQUIRED";
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  readAt: Date | string | null;
  createdAt: Date | string;
}

/**
 * Issues a short-lived, encrypted Neon Realtime capability scoped to the
 * authenticated user's notifications.
 */
export async function POST() {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  try {
    const realtime = getRealtimeServer();
    const url = getRealtimeEndpointUrl();
    const query = rawSql<LiveNotificationRow>(
      `SELECT id, title, message, type, "entityType", "entityId", "isRead", "readAt", "createdAt"
       FROM notifications
       WHERE "recipientUserId" = $1
       ORDER BY "isRead" ASC, "createdAt" DESC
       LIMIT 30`,
      [authResult.context.user.id]
    );

    const sealedQuery = await realtime.seal({ query });

    return NextResponse.json(
      { ok: true, url, sealedQuery },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    const isProd = process.env.NODE_ENV === "production";
    const message =
      !isProd && error instanceof Error
        ? error.message
        : "Realtime capability unavailable";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
