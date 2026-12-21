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

interface LeadStatsRow {
  total_leads: number;
  new_leads: number;
  qualified_leads: number;
  without_followup: number;
}

interface ProjectStatsRow {
  active_projects: number;
  delayed_projects: number;
  blocked_projects: number;
  my_assigned_projects: number;
}

interface TaskStatsRow {
  pending_tasks: number;
  overview_overdue_tasks: number;
  all_overdue_tasks: number;
  review_tasks: number;
  my_tasks_count: number;
  my_pending_reviews_count: number;
}

interface InvoiceStatsRow {
  outstanding_payments: number;
  overdue_invoices_count: number;
}

interface MeetingStatsRow {
  requiring_action: number;
  my_upcoming_meetings: number;
}

async function fetchLeadStats(): Promise<LeadStatsRow> {
  const rows = await db.$queryRaw<LeadStatsRow[]>`
    SELECT
      COUNT(*)::int AS total_leads,
      COUNT(*) FILTER (WHERE "status"::text = 'NEW_ENQUIRY')::int AS new_leads,
      COUNT(*) FILTER (
        WHERE "status"::text IN ('QUALIFIED', 'MEETING_SCHEDULED', 'PROPOSAL_SENT', 'NEGOTIATION')
      )::int AS qualified_leads,
      COUNT(*) FILTER (
        WHERE "status"::text NOT IN ('WON', 'LOST') AND "followUpDate" IS NULL
      )::int AS without_followup
    FROM "leads"
    WHERE "archivedAt" IS NULL
  `;
  return (
    rows[0] ?? {
      total_leads: 0,
      new_leads: 0,
      qualified_leads: 0,
      without_followup: 0,
    }
  );
}

async function fetchProjectStats(
  now: Date,
  userId: string
): Promise<ProjectStatsRow> {
  const rows = await db.$queryRaw<ProjectStatsRow[]>`
    SELECT
      COUNT(*) FILTER (
        WHERE p."status"::text IN ('NOT_STARTED', 'PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW')
      )::int AS active_projects,
      COUNT(*) FILTER (
        WHERE p."status"::text NOT IN ('COMPLETED', 'CANCELLED')
          AND p."dueDate" < ${now}
      )::int AS delayed_projects,
      COUNT(*) FILTER (
        WHERE p."status"::text = 'ON_HOLD'
      )::int AS blocked_projects,
      COUNT(*) FILTER (
        WHERE e."id" IS NOT NULL
          AND p."status"::text NOT IN ('COMPLETED', 'CANCELLED')
          AND (
            p."managerId" = e."id"
            OR EXISTS (
              SELECT 1 FROM "project_members" pm
              WHERE pm."projectId" = p."id" AND pm."employeeId" = e."id"
            )
          )
      )::int AS my_assigned_projects
    FROM "projects" p
    LEFT JOIN "employees" e ON e."userId" = ${userId}
    WHERE p."archivedAt" IS NULL
  `;
  return (
    rows[0] ?? {
      active_projects: 0,
      delayed_projects: 0,
      blocked_projects: 0,
      my_assigned_projects: 0,
    }
  );
}

async function fetchTaskStats(
  now: Date,
  userId: string
): Promise<TaskStatsRow> {
  const rows = await db.$queryRaw<TaskStatsRow[]>`
    SELECT
      COUNT(*) FILTER (
        WHERE t."status"::text IN ('TODO', 'IN_PROGRESS', 'REVIEW', 'CHANGES_REQUESTED', 'BLOCKED')
      )::int AS pending_tasks,
      COUNT(*) FILTER (
        WHERE t."dueDate" < ${now}
          AND t."status"::text IN ('TODO', 'IN_PROGRESS', 'REVIEW', 'CHANGES_REQUESTED', 'BLOCKED')
      )::int AS overview_overdue_tasks,
      COUNT(*) FILTER (
        WHERE t."dueDate" < ${now} AND t."status"::text <> 'COMPLETED'
      )::int AS all_overdue_tasks,
      COUNT(*) FILTER (
        WHERE t."status"::text = 'REVIEW'
      )::int AS review_tasks,
      COUNT(*) FILTER (
        WHERE e."id" IS NOT NULL
          AND t."assigneeId" = e."id"
          AND t."status"::text <> 'COMPLETED'
      )::int AS my_tasks_count,
      COUNT(*) FILTER (
        WHERE e."id" IS NOT NULL
          AND t."reviewerId" = e."id"
          AND t."status"::text = 'REVIEW'
      )::int AS my_pending_reviews_count
    FROM "tasks" t
    LEFT JOIN "employees" e ON e."userId" = ${userId}
    WHERE t."archivedAt" IS NULL
  `;
  return (
    rows[0] ?? {
      pending_tasks: 0,
      overview_overdue_tasks: 0,
      all_overdue_tasks: 0,
      review_tasks: 0,
      my_tasks_count: 0,
      my_pending_reviews_count: 0,
    }
  );
}

async function fetchInvoiceStats(now: Date): Promise<InvoiceStatsRow> {
  const rows = await db.$queryRaw<InvoiceStatsRow[]>`
    SELECT
      COALESCE(
        SUM("balanceDue") FILTER (
          WHERE "status"::text IN ('UNPAID', 'PARTIALLY_PAID', 'OVERDUE', 'ISSUED')
        ),
        0
      )::double precision AS outstanding_payments,
      COUNT(*) FILTER (
        WHERE "status"::text = 'OVERDUE'
          OR (
            "status"::text IN ('ISSUED', 'UNPAID', 'PARTIALLY_PAID')
            AND "dueDate" < ${now}
          )
      )::int AS overdue_invoices_count
    FROM "invoices"
    WHERE "archivedAt" IS NULL
  `;
  return (
    rows[0] ?? {
      outstanding_payments: 0,
      overdue_invoices_count: 0,
    }
  );
}

async function fetchMeetingStats(
  now: Date,
  userId: string
): Promise<MeetingStatsRow> {
  const rows = await db.$queryRaw<MeetingStatsRow[]>`
    SELECT
      COUNT(*) FILTER (
        WHERE m."status"::text = 'SCHEDULED' AND m."scheduledAt" < ${now}
      )::int AS requiring_action,
      COUNT(*) FILTER (
        WHERE e."id" IS NOT NULL
          AND m."status"::text = 'SCHEDULED'
          AND m."scheduledAt" >= ${now}
          AND (
            m."organizerId" = e."id"
            OR l."assignedToId" = e."id"
            OR c."accountManagerId" = e."id"
          )
      )::int AS my_upcoming_meetings
    FROM "meetings" m
    LEFT JOIN "employees" e ON e."userId" = ${userId}
    LEFT JOIN "leads" l ON l."id" = m."leadId"
    LEFT JOIN "clients" c ON c."id" = m."clientId"
  `;
  return (
    rows[0] ?? {
      requiring_action: 0,
      my_upcoming_meetings: 0,
    }
  );
}

async function fetchDashboardFeeds(
  session: InternalSessionContext,
  now: Date,
  flags: {
    canLeads: boolean;
    canClients: boolean;
    canProjects: boolean;
    canTasks: boolean;
    canFinance: boolean;
    canTeam: boolean;
    canAudit: boolean;
  }
) {
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  const nextMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  );
  const currentMonth = now.getUTCMonth() + 1;
  const currentYear = now.getUTCFullYear();

  const canSalaries = hasPermission(session, "salaries.read");

  const [
    recentEnquiriesRows,
    followUpRows,
    meetingRows,
    clientGroups,
    projectRows,
    overdueTaskRows,
    teamRows,
    paymentAgg,
    expenseAgg,
    salaryAgg,
    invoiceRows,
    paymentRows,
    auditRows,
    notificationRows,
  ] = await Promise.all([
    flags.canLeads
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
    flags.canLeads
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
    flags.canLeads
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
    flags.canClients
      ? db.client.groupBy({
          by: ["status"],
          where: { archivedAt: null },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    flags.canProjects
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
    flags.canTasks
      ? db.task.findMany({
          where: {
            archivedAt: null,
            dueDate: { lt: now },
            status: {
              in: [
                "TODO",
                "IN_PROGRESS",
                "REVIEW",
                "CHANGES_REQUESTED",
                "BLOCKED",
              ],
            },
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
    flags.canTeam
      ? db.employee.findMany({
          where: { archivedAt: null, employmentStatus: "ACTIVE" },
          orderBy: { fullName: "asc" },
          take: 6,
          select: {
            id: true,
            fullName: true,
            department: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    flags.canFinance
      ? db.payment.aggregate({
          where: {
            paymentDate: { gte: monthStart, lt: nextMonthStart },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    flags.canFinance
      ? db.expense.aggregate({
          where: {
            expenseDate: { gte: monthStart, lt: nextMonthStart },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    flags.canFinance && canSalaries
      ? db.salaryRecord.aggregate({
          where: {
            month: currentMonth,
            year: currentYear,
            paymentStatus: "PAID",
          },
          _sum: { netSalary: true },
        })
      : Promise.resolve({ _sum: { netSalary: null } }),
    flags.canFinance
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
    flags.canFinance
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
    flags.canAudit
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
    !flags.canAudit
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

  const teamIds = teamRows.map((emp) => emp.id);
  const teamTaskGroups =
    flags.canTeam && teamIds.length > 0
      ? await db.task.groupBy({
          by: ["assigneeId", "status"],
          where: { archivedAt: null, assigneeId: { in: teamIds } },
          _count: { _all: true },
        })
      : [];

  let totalClients = 0;
  let activeClients = 0;
  for (const row of clientGroups) {
    totalClients += row._count._all;
    if (row.status === "ACTIVE") activeClients += row._count._all;
  }

  const teamTaskCounts = new Map<
    string,
    { open: number; completed: number }
  >();
  for (const row of teamTaskGroups) {
    if (!row.assigneeId) continue;
    const entry = teamTaskCounts.get(row.assigneeId) ?? {
      open: 0,
      completed: 0,
    };
    if (row.status === "COMPLETED") entry.completed += row._count._all;
    else entry.open += row._count._all;
    teamTaskCounts.set(row.assigneeId, entry);
  }

  const monthlyRevenue = decimalToNumber(paymentAgg._sum.amount);
  const monthlyExpenses =
    decimalToNumber(expenseAgg._sum.amount) +
    decimalToNumber(salaryAgg._sum.netSalary);

  const activityTimeline = flags.canAudit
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
    totalClients,
    activeClients,
    monthlyRevenue,
    monthlyExpenses,
    netOperatingResult: monthlyRevenue - monthlyExpenses,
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
      const counts = teamTaskCounts.get(emp.id) ?? { open: 0, completed: 0 };
      return {
        id: emp.id,
        fullName: emp.fullName,
        departmentName: emp.department.name,
        openTasksCount: counts.open,
        completedTasksCount: counts.completed,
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

interface SignalScalarStatsRow {
  pending_proposals: number;
  pending_milestones: number;
  expiring_contracts: number;
  failed_automations: number;
}

async function fetchSignalScalarCounts(
  now: Date,
  expiryHorizon: Date
): Promise<SignalScalarStatsRow> {
  const rows = await db.$queryRaw<SignalScalarStatsRow[]>`
    SELECT
      (
        SELECT COUNT(*)::int FROM "proposals"
        WHERE "status"::text IN ('DRAFT', 'SENT', 'VIEWED')
      ) AS pending_proposals,
      (
        SELECT COUNT(*)::int FROM "project_milestones" pm
        INNER JOIN "projects" p ON p."id" = pm."projectId"
        WHERE p."archivedAt" IS NULL AND pm."status"::text <> 'COMPLETED'
      ) AS pending_milestones,
      (
        SELECT COUNT(*)::int FROM "contracts"
        WHERE "archivedAt" IS NULL
          AND "status"::text = 'ACTIVE'
          AND "endDate" >= ${now}
          AND "endDate" <= ${expiryHorizon}
      ) AS expiring_contracts,
      (
        SELECT COUNT(*)::int FROM "workflow_executions"
        WHERE "status"::text = 'FAILED'
      ) AS failed_automations
  `;
  return (
    rows[0] ?? {
      pending_proposals: 0,
      pending_milestones: 0,
      expiring_contracts: 0,
      failed_automations: 0,
    }
  );
}

/**
 * Computes real dashboard KPIs and operational feeds from underlying Neon Postgres records.
 * Each data slice is strictly gated by the signed-in user's RBAC permissions.
 */
export async function getDashboardOverview(
  session: InternalSessionContext
): Promise<DashboardOverviewData> {
  const now = new Date();
  const canLeads = hasPermission(session, "leads.read");
  const canClients = hasPermission(session, "clients.read");
  const canProjects = hasPermission(session, "projects.read");
  const canTasks = hasPermission(session, "tasks.read");
  const canFinance = hasPermission(session, "finance.read");
  const canTeam = hasPermission(session, "team.read");
  const canAudit = hasPermission(session, "settings.read");

  const [feeds, leadStats, projectStats, taskStats, invoiceStats] =
    await Promise.all([
      fetchDashboardFeeds(session, now, {
        canLeads,
        canClients,
        canProjects,
        canTasks,
        canFinance,
        canTeam,
        canAudit,
      }),
      canLeads
        ? fetchLeadStats()
        : Promise.resolve({
            total_leads: 0,
            new_leads: 0,
            qualified_leads: 0,
            without_followup: 0,
          }),
      canProjects
        ? fetchProjectStats(now, session.user.id)
        : Promise.resolve({
            active_projects: 0,
            delayed_projects: 0,
            blocked_projects: 0,
            my_assigned_projects: 0,
          }),
      canTasks
        ? fetchTaskStats(now, session.user.id)
        : Promise.resolve({
            pending_tasks: 0,
            overview_overdue_tasks: 0,
            all_overdue_tasks: 0,
            review_tasks: 0,
            my_tasks_count: 0,
            my_pending_reviews_count: 0,
          }),
      canFinance
        ? fetchInvoiceStats(now)
        : Promise.resolve({
            outstanding_payments: 0,
            overdue_invoices_count: 0,
          }),
    ]);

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
      totalLeads: leadStats.total_leads,
      newLeads: leadStats.new_leads,
      qualifiedLeads: leadStats.qualified_leads,
      totalClients: feeds.totalClients,
      activeClients: feeds.activeClients,
      activeProjects: projectStats.active_projects,
      pendingTasks: taskStats.pending_tasks,
      overdueTasksCount: taskStats.overview_overdue_tasks,
      monthlyRevenue: feeds.monthlyRevenue,
      monthlyExpenses: feeds.monthlyExpenses,
      outstandingPayments: decimalToNumber(invoiceStats.outstanding_payments),
      netOperatingResult: feeds.netOperatingResult,
    },
    recentEnquiries: feeds.recentEnquiries,
    upcomingFollowUps: feeds.upcomingFollowUps,
    upcomingMeetings: feeds.upcomingMeetings,
    projectProgress: feeds.projectProgress,
    overdueTasks: feeds.overdueTasks,
    teamPerformance: feeds.teamPerformance,
    recentInvoices: feeds.recentInvoices,
    recentPayments: feeds.recentPayments,
    activityTimeline: feeds.activityTimeline,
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

  const [
    leadStats,
    projectStats,
    taskStats,
    invoiceStats,
    meetingStats,
    scalarCounts,
    myTasksRows,
  ] = await Promise.all([
    canLeads
      ? fetchLeadStats()
      : Promise.resolve({
          total_leads: 0,
          new_leads: 0,
          qualified_leads: 0,
          without_followup: 0,
        }),
    fetchProjectStats(now, session.user.id),
    fetchTaskStats(now, session.user.id),
    canFinance
      ? fetchInvoiceStats(now)
      : Promise.resolve({
          outstanding_payments: 0,
          overdue_invoices_count: 0,
        }),
    fetchMeetingStats(now, session.user.id),
    fetchSignalScalarCounts(now, expiryHorizon),
    db.task.findMany({
      where: {
        archivedAt: null,
        status: { not: "COMPLETED" },
        assignee: { userId: session.user.id },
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
    }),
  ]);

  const tasksInReviewCount = canTasks ? taskStats.review_tasks : 0;

  return {
    pendingProposalsCount: canProposals ? scalarCounts.pending_proposals : 0,
    pendingMilestonesCount: canProjects ? scalarCounts.pending_milestones : 0,
    tasksInReviewCount,
    myWork: {
      myTasksCount: taskStats.my_tasks_count,
      myPendingReviewsCount: taskStats.my_pending_reviews_count,
      myAssignedProjectsCount: projectStats.my_assigned_projects,
      myUpcomingMeetingsCount: meetingStats.my_upcoming_meetings,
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
      leadsWithoutFollowUp: canLeads ? leadStats.without_followup : 0,
      meetingsRequiringAction: canLeads ? meetingStats.requiring_action : 0,
      overdueTasksCount: canTasks ? taskStats.all_overdue_tasks : 0,
      pendingTaskApprovals: tasksInReviewCount,
      delayedProjectsCount: canProjects ? projectStats.delayed_projects : 0,
      blockedProjectsCount: canProjects ? projectStats.blocked_projects : 0,
      overdueInvoicesCount: canFinance
        ? invoiceStats.overdue_invoices_count
        : 0,
      expiringContractsCount: canContracts
        ? scalarCounts.expiring_contracts
        : 0,
      failedAutomationsCount: canAutomations
        ? scalarCounts.failed_automations
        : 0,
    },
  };
}

/**
 * Fetches both dashboard overview KPIs/feeds and extended work/attention signals
 * in a single parallel batch, sharing consolidated table scans.
 */
export async function getDashboardPageData(
  session: InternalSessionContext
): Promise<{
  data: DashboardOverviewData;
  signals: ExtendedDashboardSignals;
}> {
  const now = new Date();
  const expiryHorizon = new Date(now.getTime() + 14 * 86_400_000);
  const canLeads = hasPermission(session, "leads.read");
  const canClients = hasPermission(session, "clients.read");
  const canProjects = hasPermission(session, "projects.read");
  const canTasks = hasPermission(session, "tasks.read");
  const canFinance = hasPermission(session, "finance.read");
  const canTeam = hasPermission(session, "team.read");
  const canAudit = hasPermission(session, "settings.read");
  const canProposals = hasPermission(session, "proposals.read");
  const canContracts = hasPermission(session, "contracts.read");
  const canAutomations = hasPermission(session, "automations.read");

  const [
    feeds,
    leadStats,
    projectStats,
    taskStats,
    invoiceStats,
    meetingStats,
    scalarCounts,
    myTasksRows,
  ] = await Promise.all([
    fetchDashboardFeeds(session, now, {
      canLeads,
      canClients,
      canProjects,
      canTasks,
      canFinance,
      canTeam,
      canAudit,
    }),
    canLeads
      ? fetchLeadStats()
      : Promise.resolve({
          total_leads: 0,
          new_leads: 0,
          qualified_leads: 0,
          without_followup: 0,
        }),
    fetchProjectStats(now, session.user.id),
    fetchTaskStats(now, session.user.id),
    canFinance
      ? fetchInvoiceStats(now)
      : Promise.resolve({
          outstanding_payments: 0,
          overdue_invoices_count: 0,
        }),
    fetchMeetingStats(now, session.user.id),
    fetchSignalScalarCounts(now, expiryHorizon),
    db.task.findMany({
      where: {
        archivedAt: null,
        status: { not: "COMPLETED" },
        assignee: { userId: session.user.id },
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
    }),
  ]);

  const tasksInReviewCount = canTasks ? taskStats.review_tasks : 0;

  return {
    data: {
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
        totalLeads: leadStats.total_leads,
        newLeads: leadStats.new_leads,
        qualifiedLeads: leadStats.qualified_leads,
        totalClients: feeds.totalClients,
        activeClients: feeds.activeClients,
        activeProjects: canProjects ? projectStats.active_projects : 0,
        pendingTasks: canTasks ? taskStats.pending_tasks : 0,
        overdueTasksCount: canTasks ? taskStats.overview_overdue_tasks : 0,
        monthlyRevenue: feeds.monthlyRevenue,
        monthlyExpenses: feeds.monthlyExpenses,
        outstandingPayments: canFinance
          ? decimalToNumber(invoiceStats.outstanding_payments)
          : 0,
        netOperatingResult: feeds.netOperatingResult,
      },
      recentEnquiries: feeds.recentEnquiries,
      upcomingFollowUps: feeds.upcomingFollowUps,
      upcomingMeetings: feeds.upcomingMeetings,
      projectProgress: feeds.projectProgress,
      overdueTasks: feeds.overdueTasks,
      teamPerformance: feeds.teamPerformance,
      recentInvoices: feeds.recentInvoices,
      recentPayments: feeds.recentPayments,
      activityTimeline: feeds.activityTimeline,
    },
    signals: {
      pendingProposalsCount: canProposals ? scalarCounts.pending_proposals : 0,
      pendingMilestonesCount: canProjects ? scalarCounts.pending_milestones : 0,
      tasksInReviewCount,
      myWork: {
        myTasksCount: taskStats.my_tasks_count,
        myPendingReviewsCount: taskStats.my_pending_reviews_count,
        myAssignedProjectsCount: projectStats.my_assigned_projects,
        myUpcomingMeetingsCount: meetingStats.my_upcoming_meetings,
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
        leadsWithoutFollowUp: canLeads ? leadStats.without_followup : 0,
        meetingsRequiringAction: canLeads ? meetingStats.requiring_action : 0,
        overdueTasksCount: canTasks ? taskStats.all_overdue_tasks : 0,
        pendingTaskApprovals: tasksInReviewCount,
        delayedProjectsCount: canProjects ? projectStats.delayed_projects : 0,
        blockedProjectsCount: canProjects ? projectStats.blocked_projects : 0,
        overdueInvoicesCount: canFinance
          ? invoiceStats.overdue_invoices_count
          : 0,
        expiringContractsCount: canContracts
          ? scalarCounts.expiring_contracts
          : 0,
        failedAutomationsCount: canAutomations
          ? scalarCounts.failed_automations
          : 0,
      },
    },
  };
}
