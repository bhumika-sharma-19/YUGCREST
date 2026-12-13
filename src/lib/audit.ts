import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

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
