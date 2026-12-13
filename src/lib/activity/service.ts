import { db } from "@/lib/db";

export interface ActivityTimelineEntry {
  id: string;
  source: "AUDIT" | "LEAD_ACTIVITY" | "MEETING";
  action: string;
  title: string;
  description: string | null;
  actorName: string;
  entityType: string;
  entityId: string;
  timestamp: string;
}

/**
 * Aggregates chronological timeline events for a Client across its audit logs,
 * proposals, contracts, projects, invoices, payments, meetings, and originating lead.
 */
export async function getClientActivityTimeline(params: {
  clientId: string;
  leadId?: string | null;
  proposalIds: string[];
  contractIds: string[];
  projectIds: string[];
  invoiceIds: string[];
}): Promise<ActivityTimelineEntry[]> {
  const filters: Array<{ entityType: string; entityId: { in: string[] } }> = [
    { entityType: "Client", entityId: { in: [params.clientId] } },
  ];
  if (params.leadId) {
    filters.push({ entityType: "Lead", entityId: { in: [params.leadId] } });
  }
  if (params.proposalIds.length > 0) {
    filters.push({ entityType: "Proposal", entityId: { in: params.proposalIds } });
  }
  if (params.contractIds.length > 0) {
    filters.push({ entityType: "Contract", entityId: { in: params.contractIds } });
  }
  if (params.projectIds.length > 0) {
    filters.push({ entityType: "Project", entityId: { in: params.projectIds } });
  }
  if (params.invoiceIds.length > 0) {
    filters.push({ entityType: "Invoice", entityId: { in: params.invoiceIds } });
  }

  const [auditRows, leadActivities] = await Promise.all([
    db.auditLog.findMany({
      where: { OR: filters },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        summary: true,
        createdAt: true,
        actor: { select: { name: true } },
      },
    }),
    params.leadId
      ? db.leadActivity.findMany({
          where: { leadId: params.leadId },
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            leadId: true,
            type: true,
            subject: true,
            description: true,
            createdAt: true,
            createdByUser: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const entries: ActivityTimelineEntry[] = [
    ...auditRows.map((a) => ({
      id: `audit-${a.id}`,
      source: "AUDIT" as const,
      action: a.action,
      title: a.summary,
      description: `${a.entityType} · ${a.action}`,
      actorName: a.actor?.name ?? "System Automation",
      entityType: a.entityType,
      entityId: a.entityId,
      timestamp: a.createdAt.toISOString(),
    })),
    ...leadActivities.map((la) => ({
      id: `lead-act-${la.id}`,
      source: "LEAD_ACTIVITY" as const,
      action: la.type,
      title: la.subject,
      description: la.description,
      actorName: la.createdByUser?.name ?? "System",
      entityType: "Lead",
      entityId: la.leadId,
      timestamp: la.createdAt.toISOString(),
    })),
  ];

  entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return entries.slice(0, 60);
}

/**
 * Aggregates chronological timeline events for a Project across project audits
 * and its tasks.
 */
export async function getProjectActivityTimeline(params: {
  projectId: string;
  taskIds: string[];
}): Promise<ActivityTimelineEntry[]> {
  const filters: Array<{ entityType: string; entityId: { in: string[] } }> = [
    { entityType: "Project", entityId: { in: [params.projectId] } },
  ];
  if (params.taskIds.length > 0) {
    filters.push({ entityType: "Task", entityId: { in: params.taskIds } });
  }

  const auditRows = await db.auditLog.findMany({
    where: { OR: filters },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      summary: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  });

  return auditRows.map((a) => ({
    id: `audit-${a.id}`,
    source: "AUDIT",
    action: a.action,
    title: a.summary,
    description: `${a.entityType} · ${a.action}`,
    actorName: a.actor?.name ?? "System Automation",
    entityType: a.entityType,
    entityId: a.entityId,
    timestamp: a.createdAt.toISOString(),
  }));
}
