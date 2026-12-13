export function getEntityActionUrl(
  entityType: string | null | undefined,
  entityId: string | null | undefined
): string | null {
  if (!entityType || !entityId) return null;
  switch (entityType.toLowerCase()) {
    case "lead":
      return `/admin/leads/${entityId}`;
    case "meeting":
      return `/admin/leads`;
    case "client":
    case "onboarding":
    case "clientonboarding":
      return `/admin/clients/${entityId}`;
    case "proposal":
      return `/admin/proposals/${entityId}`;
    case "contract":
      return `/admin/contracts/${entityId}`;
    case "project":
    case "milestone":
      return `/admin/projects/${entityId}`;
    case "task":
      return `/admin/tasks?taskId=${encodeURIComponent(entityId)}`;
    case "invoice":
      return `/admin/invoices/${entityId}`;
    case "payment":
      return `/admin/payments`;
    case "campaign":
      return `/admin/marketing/${entityId}`;
    case "automationrule":
    case "workflowrule":
    case "workflowexecution":
      return `/admin/automations`;
    default:
      return null;
  }
}
