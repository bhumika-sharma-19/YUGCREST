import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Generates a unique date-stamped business reference code (e.g. YC-LD-20261213-A1B2C3).
 */
export function generatePrefixedCode(prefix: string): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
}

export interface RecordAuditLogInput {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

/**
 * Persists an audit trail entry for important creates, edits, archival changes,
 * and security events. Accepts an optional transaction client for atomic writes.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput,
  tx?: Prisma.TransactionClient
) {
  const client = tx ?? db;
  return client.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
      metadata: input.metadata,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
