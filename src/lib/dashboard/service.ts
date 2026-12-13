import { hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";

export interface DashboardOverviewData {
  visibility: {
    leads: boolean;
    clients: boolean;
    projects: boolean;
    tasks: boolean;
    finance: boolean;
    team: boolean;
    audit: boolean;
  };
  kpis: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    totalClients: number;
    activeClients: number;
    activeProjects: number;
    pendingTasks: number;
    overdueTasksCount: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    outstandingPayments: number;
    netOperatingResult: number;
  };
  recentEnquiries: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    businessName: string | null;
    interestedServiceText: string | null;
    status: string;
    enquiryDate: string;
  }>;
  upcomingFollowUps: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    followUpDate: string | null;
    status: string;
  }>;
  upcomingMeetings: Array<{
    id: string;
    subject: string;
    scheduledAt: string | null;
    leadName: string;
  }>;
  projectProgress: Array<{
    id: string;
    projectCode: string;
    name: string;
    clientName: string;
    status: string;
    progressPercent: number;
    dueDate: string | null;
  }>;
  overdueTasks: Array<{
    id: string;
    title: string;
    priority: string;
    dueDate: string | null;
    assigneeName: string | null;
    projectName: string | null;
  }>;
  teamPerformance: Array<{
    id: string;
    fullName: string;
    departmentName: string;
    openTasksCount: number;
    completedTasksCount: number;
  }>;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    clientName: string;
    totalAmount: number;
    balanceDue: number;
    status: string;
    dueDate: string;
  }>;
  recentPayments: Array<{
    id: string;
    paymentNumber: string;
    clientName: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
  }>;
  activityTimeline: Array<{
    id: string;
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
}

function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Computes real dashboard KPIs and operational feeds from underlying Neon Postgres records.
 * Each data slice is strictly gated by the signed-in user's RBAC permissions.
 */
export async function getDashboardOverview(
  session: InternalSessionContext
): Promise<DashboardOverviewData> {
  const canLeads = hasPermission(session, "leads.read");
  const canClients = hasPermission(session, "clients.read");
  const canProjects = hasPermission(session, "projects.read");
  const canTasks = hasPermission(session, "tasks.read");
  const canFinance = hasPermission(session, "finance.read");
  const canTeam = hasPermission(session, "team.read");
  const canAudit = hasPermission(session, "settings.read");

  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  const nextMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  );
  const currentMonth = now.getUTCMonth() + 1;
  const currentYear = now.getUTCFullYear();

  const [
    totalLeads,
    newLeads,
    qualifiedLeads,
    recentEnquiriesRows,
    followUpRows,
    meetingRows,
    totalClients,
    activeClients,
    activeProjects,
    projectRows,
    pendingTasks,
    overdueTasksCount,
    overdueTaskRows,
    teamRows,
    paymentAgg,
    expenseAgg,
    salaryAgg,
    receivableAgg,
    invoiceRows,
    paymentRows,
    auditRows,
    notificationRows,
  ] = await Promise.all([
    canLeads
      ? db.lead.count({ where: { archivedAt: null } })
      : Promise.resolve(0),
    canLeads
      ? db.lead.count({ where: { archivedAt: null, status: "NEW_ENQUIRY" } })
      : Promise.resolve(0),
    canLeads
      ? db.lead.count({
          where: {
            archivedAt: null,
            status: {
              in: [
                "QUALIFIED",
                "MEETING_SCHEDULED",
                "PROPOSAL_SENT",
                "NEGOTIATION",
              ],
            },
          },
        })
      : Promise.resolve(0),
    canLeads
      ? db.lead.findMany({
          where: { archivedAt: null },
          orderBy: { enquiryDate: "desc" },
          take: 5,
          select: {
            id: true,
            leadCode: true,
            fullName: true,
            businessName: true,
            interestedServiceText: true,
            status: true,
            enquiryDate: true,
          },
        })
      : Promise.resolve([]),
    canLeads
      ? db.lead.findMany({
          where: {
            archivedAt: null,
            followUpDate: { not: null },
            status: { notIn: ["WON", "LOST"] },
          },
          orderBy: { followUpDate: "asc" },
          take: 5,
          select: {
            id: true,
            leadCode: true,
            fullName: true,
            followUpDate: true,
            status: true,
          },
        })
      : Promise.resolve([]),
    canLeads
      ? db.leadActivity.findMany({
          where: {
            type: "MEETING",
            completedAt: null,
            scheduledAt: { not: null },
          },
          orderBy: { scheduledAt: "asc" },
          take: 5,
          select: {
            id: true,
            subject: true,
            scheduledAt: true,
            lead: { select: { fullName: true } },
          },
        })
      : Promise.resolve([]),
    canClients
      ? db.client.count({ where: { archivedAt: null } })
      : Promise.resolve(0),
    canClients
      ? db.client.count({ where: { archivedAt: null, status: "ACTIVE" } })
      : Promise.resolve(0),
    canProjects
      ? db.project.count({
          where: {
            archivedAt: null,
            status: { in: ["NOT_STARTED", "IN_PROGRESS", "UNDER_REVIEW"] },
          },
        })
      : Promise.resolve(0),
    canProjects
      ? db.project.findMany({
          where: {
            archivedAt: null,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
          },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 5,
          select: {
            id: true,
            projectCode: true,
            name: true,
            status: true,
            progressPercent: true,
            dueDate: true,
            client: { select: { companyName: true } },
          },
        })
      : Promise.resolve([]),
    canTasks
      ? db.task.count({
          where: {
            archivedAt: null,
            status: { in: ["TODO", "IN_PROGRESS", "REVIEW", "BLOCKED"] },
          },
        })
      : Promise.resolve(0),
    canTasks
      ? db.task.count({
          where: {
            archivedAt: null,
            dueDate: { lt: now },
            status: { in: ["TODO", "IN_PROGRESS", "REVIEW", "BLOCKED"] },
          },
        })
      : Promise.resolve(0),
    canTasks
      ? db.task.findMany({
          where: {
            archivedAt: null,
            dueDate: { lt: now },
            status: { in: ["TODO", "IN_PROGRESS", "REVIEW", "BLOCKED"] },
          },
          orderBy: { dueDate: "asc" },
          take: 5,
          select: {
            id: true,
            title: true,
            priority: true,
            dueDate: true,
            assignee: { select: { fullName: true } },
            project: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    canTeam
      ? db.employee.findMany({
          where: { archivedAt: null, employmentStatus: "ACTIVE" },
          orderBy: { fullName: "asc" },
          take: 6,
          select: {
            id: true,
            fullName: true,
            department: { select: { name: true } },
            assignedTasks: {
              where: { archivedAt: null },
              select: { status: true },
            },
          },
        })
      : Promise.resolve([]),
    canFinance
      ? db.payment.aggregate({
          where: {
            paymentDate: { gte: monthStart, lt: nextMonthStart },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canFinance
      ? db.expense.aggregate({
          where: {
            expenseDate: { gte: monthStart, lt: nextMonthStart },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canFinance
      ? db.salaryRecord.aggregate({
          where: {
            month: currentMonth,
            year: currentYear,
            paymentStatus: "PAID",
          },
          _sum: { netSalary: true },
        })
      : Promise.resolve({ _sum: { netSalary: null } }),
    canFinance
      ? db.invoice.aggregate({
          where: {
            archivedAt: null,
            status: { in: ["UNPAID", "PARTIALLY_PAID", "OVERDUE", "ISSUED"] },
          },
          _sum: { balanceDue: true },
        })
      : Promise.resolve({ _sum: { balanceDue: null } }),
    canFinance
      ? db.invoice.findMany({
          where: { archivedAt: null },
          orderBy: { invoiceDate: "desc" },
          take: 5,
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            balanceDue: true,
            status: true,
            dueDate: true,
            client: { select: { companyName: true } },
          },
        })
      : Promise.resolve([]),
    canFinance
      ? db.payment.findMany({
          orderBy: { paymentDate: "desc" },
          take: 5,
          select: {
            id: true,
            paymentNumber: true,
            amount: true,
            paymentDate: true,
            paymentMethod: true,
            client: { select: { companyName: true } },
          },
        })
      : Promise.resolve([]),
    canAudit
      ? db.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            action: true,
            entityType: true,
            summary: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    !canAudit
      ? db.notification.findMany({
          where: { recipientUserId: session.user.id },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            title: true,
            message: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const monthlyRevenue = decimalToNumber(paymentAgg._sum.amount);
  const monthlyExpenses =
    decimalToNumber(expenseAgg._sum.amount) +
    decimalToNumber(salaryAgg._sum.netSalary);
  const outstandingPayments = decimalToNumber(receivableAgg._sum.balanceDue);
  const netOperatingResult = monthlyRevenue - monthlyExpenses;

  const activityTimeline = canAudit
    ? auditRows.map((row) => ({
        id: row.id,
        title: `${row.action} · ${row.entityType}`,
        subtitle: row.summary,
        timestamp: row.createdAt.toISOString(),
      }))
    : notificationRows.map((row) => ({
        id: row.id,
        title: row.title,
        subtitle: row.message,
        timestamp: row.createdAt.toISOString(),
      }));

  return {
    visibility: {
      leads: canLeads,
      clients: canClients,
      projects: canProjects,
      tasks: canTasks,
      finance: canFinance,
      team: canTeam,
      audit: canAudit,
    },
    kpis: {
      totalLeads,
      newLeads,
      qualifiedLeads,
      totalClients,
      activeClients,
      activeProjects,
      pendingTasks,
      overdueTasksCount,
      monthlyRevenue,
      monthlyExpenses,
      outstandingPayments,
      netOperatingResult,
    },
    recentEnquiries: recentEnquiriesRows.map((row) => ({
      ...row,
      enquiryDate: row.enquiryDate.toISOString(),
    })),
    upcomingFollowUps: followUpRows.map((row) => ({
      ...row,
      followUpDate: row.followUpDate ? row.followUpDate.toISOString() : null,
    })),
    upcomingMeetings: meetingRows.map((row) => ({
      id: row.id,
      subject: row.subject,
      scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
      leadName: row.lead.fullName,
    })),
    projectProgress: projectRows.map((row) => ({
      id: row.id,
      projectCode: row.projectCode,
      name: row.name,
      clientName: row.client.companyName,
      status: row.status,
      progressPercent: row.progressPercent,
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
    })),
    overdueTasks: overdueTaskRows.map((row) => ({
      id: row.id,
      title: row.title,
      priority: row.priority,
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      assigneeName: row.assignee?.fullName ?? null,
      projectName: row.project?.name ?? null,
    })),
    teamPerformance: teamRows.map((emp) => {
      let openTasksCount = 0;
      let completedTasksCount = 0;
      for (const task of emp.assignedTasks) {
        if (task.status === "COMPLETED") completedTasksCount += 1;
        else openTasksCount += 1;
      }
      return {
        id: emp.id,
        fullName: emp.fullName,
        departmentName: emp.department.name,
        openTasksCount,
        completedTasksCount,
      };
    }),
    recentInvoices: invoiceRows.map((row) => ({
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      clientName: row.client.companyName,
      totalAmount: decimalToNumber(row.totalAmount),
      balanceDue: decimalToNumber(row.balanceDue),
      status: row.status,
      dueDate: row.dueDate.toISOString(),
    })),
    recentPayments: paymentRows.map((row) => ({
      id: row.id,
      paymentNumber: row.paymentNumber,
      clientName: row.client.companyName,
      amount: decimalToNumber(row.amount),
      paymentDate: row.paymentDate.toISOString(),
      paymentMethod: row.paymentMethod,
    })),
    activityTimeline,
  };
}

export interface ExtendedDashboardSignals {
  pendingProposalsCount: number;
  pendingMilestonesCount: number;
  tasksInReviewCount: number;
  myWork: {
    myTasksCount: number;
    myPendingReviewsCount: number;
    myAssignedProjectsCount: number;
    myUpcomingMeetingsCount: number;
    myTasks: Array<{
      id: string;
      title: string;
      status: string;
      priority: string;
      dueDate: string | null;
      projectName: string | null;
    }>;
  };
  attention: {
    leadsWithoutFollowUp: number;
    meetingsRequiringAction: number;
    overdueTasksCount: number;
    pendingTaskApprovals: number;
    delayedProjectsCount: number;
    blockedProjectsCount: number;
    overdueInvoicesCount: number;
    expiringContractsCount: number;
    failedAutomationsCount: number;
  };
}

export async function getExtendedDashboardSignals(
  session: InternalSessionContext
): Promise<ExtendedDashboardSignals> {
  const now = new Date();
  const expiryHorizon = new Date(now.getTime() + 14 * 86_400_000);
  const canLeads = hasPermission(session, "leads.read");
  const canProposals = hasPermission(session, "proposals.read");
  const canContracts = hasPermission(session, "contracts.read");
  const canProjects = hasPermission(session, "projects.read");
  const canTasks = hasPermission(session, "tasks.read");
  const canFinance = hasPermission(session, "finance.read");
  const canAutomations = hasPermission(session, "automations.read");

  const employee = await db.employee.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });
  const empId = employee?.id ?? "__none__";

  const [
    pendingProposalsCount,
    pendingMilestonesCount,
    tasksInReviewCount,
    myTasksRows,
    myTasksCount,
    myPendingReviewsCount,
    myAssignedProjectsCount,
    myUpcomingMeetingsCount,
    leadsWithoutFollowUp,
    meetingsRequiringAction,
    overdueTasksCount,
    delayedProjectsCount,
    blockedProjectsCount,
    overdueInvoicesCount,
    expiringContractsCount,
    failedAutomationsCount,
  ] = await Promise.all([
    canProposals
      ? db.proposal.count({
          where: { status: { in: ["DRAFT", "SENT", "VIEWED"] } },
        })
      : Promise.resolve(0),
    canProjects
      ? db.projectMilestone.count({
          where: { project: { archivedAt: null }, status: { not: "COMPLETED" } },
        })
      : Promise.resolve(0),
    canTasks
      ? db.task.count({
          where: { archivedAt: null, status: "REVIEW" },
        })
      : Promise.resolve(0),
    employee
      ? db.task.findMany({
          where: {
            archivedAt: null,
            assigneeId: empId,
            status: { not: "COMPLETED" },
          },
          orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
          take: 6,
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            project: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    employee
      ? db.task.count({
          where: {
            archivedAt: null,
            assigneeId: empId,
            status: { not: "COMPLETED" },
          },
        })
      : Promise.resolve(0),
    employee
      ? db.task.count({
          where: {
            archivedAt: null,
            reviewerId: empId,
            status: "REVIEW",
          },
        })
      : Promise.resolve(0),
    employee
      ? db.project.count({
          where: {
            archivedAt: null,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
            OR: [
              { managerId: empId },
              { members: { some: { employeeId: empId } } },
            ],
          },
        })
      : Promise.resolve(0),
    employee
      ? db.meeting.count({
          where: {
            status: "SCHEDULED",
            scheduledAt: { gte: now },
            OR: [
              { organizerId: empId },
              { lead: { assignedToId: empId } },
              { client: { accountManagerId: empId } },
            ],
          },
        })
      : Promise.resolve(0),
    canLeads
      ? db.lead.count({
          where: {
            archivedAt: null,
            status: { notIn: ["WON", "LOST"] },
            followUpDate: null,
          },
        })
      : Promise.resolve(0),
    canLeads
      ? db.meeting.count({
          where: {
            status: "SCHEDULED",
            scheduledAt: { lt: now },
          },
        })
      : Promise.resolve(0),
    canTasks
      ? db.task.count({
          where: {
            archivedAt: null,
            status: { not: "COMPLETED" },
            dueDate: { lt: now },
          },
        })
      : Promise.resolve(0),
    canProjects
      ? db.project.count({
          where: {
            archivedAt: null,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
            dueDate: { lt: now },
          },
        })
      : Promise.resolve(0),
    canProjects
      ? db.project.count({
          where: {
            archivedAt: null,
            status: "ON_HOLD",
          },
        })
      : Promise.resolve(0),
    canFinance
      ? db.invoice.count({
          where: {
            archivedAt: null,
            OR: [
              { status: "OVERDUE" },
              {
                status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID"] },
                dueDate: { lt: now },
              },
            ],
          },
        })
      : Promise.resolve(0),
    canContracts
      ? db.contract.count({
          where: {
            archivedAt: null,
            status: "ACTIVE",
            endDate: { gte: now, lte: expiryHorizon },
          },
        })
      : Promise.resolve(0),
    canAutomations
      ? db.workflowExecution.count({
          where: { status: "FAILED" },
        })
      : Promise.resolve(0),
  ]);

  return {
    pendingProposalsCount,
    pendingMilestonesCount,
    tasksInReviewCount,
    myWork: {
      myTasksCount,
      myPendingReviewsCount,
      myAssignedProjectsCount,
      myUpcomingMeetingsCount,
      myTasks: myTasksRows.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ? t.dueDate.toISOString() : null,
        projectName: t.project?.name ?? null,
      })),
    },
    attention: {
      leadsWithoutFollowUp,
      meetingsRequiringAction,
      overdueTasksCount,
      pendingTaskApprovals: tasksInReviewCount,
      delayedProjectsCount,
      blockedProjectsCount,
      overdueInvoicesCount,
      expiringContractsCount,
      failedAutomationsCount,
    },
  };
}
