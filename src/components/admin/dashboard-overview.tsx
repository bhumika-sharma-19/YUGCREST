"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  IndianRupee,
  Receipt,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type {
  DashboardOverviewData,
  ExtendedDashboardSignals,
} from "@/lib/dashboard/service";
import { formatINR, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type FocusTab = "all" | "crm" | "delivery" | "finance";

interface DashboardOverviewProps {
  userName: string;
  roleName: string;
  roleSlug: string;
  permissionCount: number;
  data: DashboardOverviewData;
  signals?: ExtendedDashboardSignals;
}

interface KpiCardSpec {
  id: string;
  label: string;
  value: string;
  helper: string;
  href: string;
  icon: LucideIcon;
  tone: "sky" | "mint" | "lavender" | "rose" | "neutral";
}

const TONE_CLASSES: Record<
  KpiCardSpec["tone"],
  { badge: string; value: string }
> = {
  sky: {
    badge: "bg-[#EBF3FC] text-[#3569A4] border-[#BFD7ED]",
    value: "text-[#111827]",
  },
  mint: {
    badge: "bg-[#EAF6F1] text-[#3E7B65] border-[#B8D8CC]",
    value: "text-[#111827]",
  },
  lavender: {
    badge: "bg-[#F1EFFA] text-[#5B5294] border-[#D3CEE9]",
    value: "text-[#111827]",
  },
  rose: {
    badge: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    value: "text-[#B91C1C]",
  },
  neutral: {
    badge: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
    value: "text-[#111827]",
  },
};

function buildVisibleKpis(data: DashboardOverviewData): KpiCardSpec[] {
  const cards: KpiCardSpec[] = [];
  const { visibility, kpis } = data;

  if (visibility.leads) {
    cards.push({
      id: "leads",
      label: "Total Leads",
      value: String(kpis.totalLeads),
      helper: `${kpis.newLeads} new · ${kpis.qualifiedLeads} in pipeline`,
      href: "/admin/leads",
      icon: UserPlus,
      tone: "sky",
    });
  }

  if (visibility.clients) {
    cards.push({
      id: "clients",
      label: "Active Clients",
      value: String(kpis.activeClients),
      helper: `${kpis.totalClients} total client accounts`,
      href: "/admin/clients",
      icon: Briefcase,
      tone: "mint",
    });
  }

  if (visibility.projects) {
    cards.push({
      id: "projects",
      label: "Active Projects",
      value: String(kpis.activeProjects),
      helper: "In active delivery or onboarding",
      href: "/admin/projects",
      icon: FolderKanban,
      tone: "lavender",
    });
  }

  if (visibility.tasks) {
    cards.push({
      id: "tasks",
      label: "Pending Tasks",
      value: String(kpis.pendingTasks),
      helper:
        kpis.overdueTasksCount > 0
          ? `${kpis.overdueTasksCount} overdue requiring attention`
          : "All active tasks on schedule",
      href: "/admin/tasks",
      icon: kpis.overdueTasksCount > 0 ? AlertTriangle : CheckCircle2,
      tone: kpis.overdueTasksCount > 0 ? "rose" : "mint",
    });
  }

  if (visibility.finance) {
    cards.push(
      {
        id: "revenue",
        label: "Monthly Collected Revenue",
        value: formatINR(kpis.monthlyRevenue),
        helper: "Cleared payments recorded this month",
        href: "/admin/payments",
        icon: IndianRupee,
        tone: "mint",
      },
      {
        id: "expenses",
        label: "Monthly Expenses",
        value: formatINR(kpis.monthlyExpenses),
        helper: "Expenses & paid payroll this month",
        href: "/admin/expenses",
        icon: Wallet,
        tone: "lavender",
      },
      {
        id: "outstanding",
        label: "Outstanding Payments",
        value: formatINR(kpis.outstandingPayments),
        helper: "Open invoice balances receivable",
        href: "/admin/invoices",
        icon: Receipt,
        tone: kpis.outstandingPayments > 0 ? "sky" : "neutral",
      },
      {
        id: "net",
        label: "Net Operating Result",
        value: formatINR(kpis.netOperatingResult),
        helper: "Monthly collected revenue minus expenses",
        href: "/admin/finance",
        icon: TrendingUp,
        tone: kpis.netOperatingResult >= 0 ? "mint" : "rose",
      }
    );
  }

  return cards;
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let tone = "bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]";
  if (
    normalized.includes("active") ||
    normalized.includes("qualified") ||
    normalized.includes("paid") ||
    normalized.includes("completed")
  ) {
    tone = "bg-[#EAF6F1] text-[#111827] border-[#B8D8CC]";
  } else if (
    normalized.includes("overdue") ||
    normalized.includes("urgent") ||
    normalized.includes("high")
  ) {
    tone = "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
  } else if (
    normalized.includes("new") ||
    normalized.includes("pending") ||
    normalized.includes("in_progress") ||
    normalized.includes("partial")
  ) {
    tone = "bg-[#EBF3FC] text-[#111827] border-[#BFD7ED]";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
        tone
      )}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function SectionCard({
  title,
  subtitle,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  subtitle: string;
  actionHref?: string;
  actionLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-[#F3F4F6] px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-bold text-[#111827]">{title}</h2>
          <p className="mt-0.5 text-xs text-[#6B7280]">{subtitle}</p>
        </div>
        {actionHref && actionLabel ? (
          <Link
            href={actionHref}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#111827] transition-colors hover:text-[#4B5563]"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="size-3.5 text-[#7FB8A3]" />
          </Link>
        ) : null}
      </div>
      <div className="flex-1 p-5 sm:p-6">{children}</div>
    </section>
  );
}

function EmptyNotice({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-7 text-center text-xs text-[#6B7280]">
      {message}
    </div>
  );
}

export function DashboardOverview({
  userName,
  roleName,
  roleSlug,
  permissionCount,
  data,
  signals,
}: DashboardOverviewProps) {
  const [activeTab, setActiveTab] = useState<FocusTab>("all");
  const kpiCards = buildVisibleKpis(data);

  const hasCrm = data.visibility.leads;
  const hasDelivery =
    data.visibility.projects || data.visibility.tasks || data.visibility.team;
  const hasFinance = data.visibility.finance;

  const tabs: Array<{ id: FocusTab; label: string; visible: boolean }> = [
    { id: "all", label: "All Views", visible: true },
    { id: "crm", label: "Sales & CRM", visible: hasCrm },
    { id: "delivery", label: "Delivery & Team", visible: hasDelivery },
    { id: "finance", label: "Finance", visible: hasFinance },
  ];
  const visibleTabs = tabs.filter((tab) => tab.visible);

  const showCrmPanels =
    hasCrm && (activeTab === "all" || activeTab === "crm");
  const showDeliveryPanels =
    hasDelivery && (activeTab === "all" || activeTab === "delivery");
  const showFinancePanels =
    hasFinance && (activeTab === "all" || activeTab === "finance");

  const funnelTotal = Math.max(
    1,
    data.kpis.newLeads +
      data.kpis.qualifiedLeads +
      (data.visibility.clients ? data.kpis.activeClients : 0)
  );
  const newLeadPct = Math.round((data.kpis.newLeads / funnelTotal) * 100);
  const pipelineLeadPct = Math.round(
    (data.kpis.qualifiedLeads / funnelTotal) * 100
  );
  const activeClientPct = data.visibility.clients
    ? Math.max(0, 100 - newLeadPct - pipelineLeadPct)
    : 0;

  const financeMax = Math.max(
    1,
    data.kpis.monthlyRevenue,
    data.kpis.monthlyExpenses,
    data.kpis.outstandingPayments
  );

  const attentionAlerts = [
    data.visibility.leads && data.kpis.newLeads > 0
      ? {
          id: "new-leads",
          label: `${data.kpis.newLeads} new enquiries awaiting follow-up`,
          href: "/admin/leads",
          tone: "border-[#BFD7ED] bg-[#EBF3FC] text-[#111827]",
        }
      : null,
    data.visibility.leads && (signals?.attention.leadsWithoutFollowUp ?? 0) > 0
      ? {
          id: "leads-no-followup",
          label: `${signals!.attention.leadsWithoutFollowUp} open leads without follow-up`,
          href: "/admin/leads",
          tone: "border-[#FDE68A] bg-[#FEFCE8] text-[#92400E]",
        }
      : null,
    data.visibility.leads && (signals?.attention.meetingsRequiringAction ?? 0) > 0
      ? {
          id: "meetings-action",
          label: `${signals!.attention.meetingsRequiringAction} meetings need completion notes`,
          href: "/admin/leads",
          tone: "border-[#D3CEE9] bg-[#F1EFFA] text-[#111827]",
        }
      : null,
    data.visibility.tasks && (signals?.attention.pendingTaskApprovals ?? 0) > 0
      ? {
          id: "pending-reviews",
          label: `${signals!.attention.pendingTaskApprovals} tasks awaiting review`,
          href: "/admin/tasks",
          tone: "border-[#BFD7ED] bg-[#EBF3FC] text-[#111827]",
        }
      : null,
    data.visibility.tasks && data.kpis.overdueTasksCount > 0
      ? {
          id: "overdue-tasks",
          label: `${data.kpis.overdueTasksCount} overdue tasks`,
          href: "/admin/tasks",
          tone: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        }
      : null,
    data.visibility.projects && (signals?.attention.delayedProjectsCount ?? 0) > 0
      ? {
          id: "delayed-projects",
          label: `${signals!.attention.delayedProjectsCount} delayed projects`,
          href: "/admin/projects",
          tone: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        }
      : null,
    data.visibility.projects && (signals?.attention.blockedProjectsCount ?? 0) > 0
      ? {
          id: "blocked-projects",
          label: `${signals!.attention.blockedProjectsCount} projects on hold`,
          href: "/admin/projects",
          tone: "border-[#FDE68A] bg-[#FEFCE8] text-[#92400E]",
        }
      : null,
    data.visibility.finance && (signals?.attention.overdueInvoicesCount ?? 0) > 0
      ? {
          id: "overdue-invoices",
          label: `${signals!.attention.overdueInvoicesCount} overdue invoices`,
          href: "/admin/invoices",
          tone: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        }
      : null,
    (signals?.attention.expiringContractsCount ?? 0) > 0
      ? {
          id: "expiring-contracts",
          label: `${signals!.attention.expiringContractsCount} contracts expiring within 14d`,
          href: "/admin/contracts",
          tone: "border-[#FDE68A] bg-[#FEFCE8] text-[#92400E]",
        }
      : null,
    (signals?.attention.failedAutomationsCount ?? 0) > 0
      ? {
          id: "failed-automations",
          label: `${signals!.attention.failedAutomationsCount} failed automation runs`,
          href: "/admin/automations",
          tone: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        }
      : null,
    data.visibility.finance && data.kpis.outstandingPayments > 0
      ? {
          id: "receivables",
          label: `${formatINR(data.kpis.outstandingPayments)} open invoices`,
          href: "/admin/invoices",
          tone: "border-[#D3CEE9] bg-[#F1EFFA] text-[#111827]",
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-6">
      {/* 1. Executive Header + Attention Strip */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#B8D8CC] bg-[#EAF6F1] px-3 py-1 text-xs font-semibold text-[#111827]">
            <ShieldCheck className="size-3.5 text-[#4F9179]" />
            <span>{roleName}</span>
            <span className="text-[#7FB8A3]">·</span>
            <span className="text-[#4B5563]">
              {roleSlug === "owner"
                ? "Full Workspace Access"
                : `${permissionCount} active permissions`}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#111827] sm:text-[1.8rem]">
            Welcome back, {userName}
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            Real-time overview of inbound enquiries, active client delivery, and
            financial status tailored to your role.
          </p>
        </div>

        {attentionAlerts.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#F3F4F6] pt-4">
            <span className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Needs attention:
            </span>
            {attentionAlerts.map((alert) => (
              <Link
                key={alert.id}
                href={alert.href}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-opacity hover:opacity-85",
                  alert.tone
                )}
              >
                <span>{alert.label}</span>
                <ArrowRight className="size-3" />
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      {/* 2. Role-Filtered Clickable KPI Cards */}
      {kpiCards.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const tone = TONE_CLASSES[card.tone];
            return (
              <Link
                key={card.id}
                href={card.href}
                className="group rounded-2xl border border-[#E5E7EB] bg-white p-5 transition-all hover:border-[#A5D1C1] hover:shadow-[0_10px_24px_-14px_rgba(17,24,39,0.12)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#6B7280]">
                    {card.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex size-8 items-center justify-center rounded-lg border",
                      tone.badge
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                </div>
                <p
                  className={cn(
                    "mt-3 text-2xl font-bold tracking-tight",
                    tone.value
                  )}
                >
                  {card.value}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                  <span className="truncate">{card.helper}</span>
                  <ChevronRight className="size-3.5 shrink-0 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5 group-hover:text-[#111827]" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm text-[#4B5563]">
          Your role currently grants dashboard entry without CRM, delivery, or
          finance KPI scopes. Contact the agency owner in Team &amp; Roles if
          you need expanded module visibility.
        </div>
      )}

      {/* 2b. Role-Scoped Personal Work Queue & Pipeline Signals */}
      {signals ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">My Queue</h2>
                <p className="text-xs text-[#6B7280]">
                  Your active task assignments, pending approvals, and upcoming schedule
                </p>
              </div>
              <Link
                href="/admin/tasks"
                className="text-xs font-semibold text-[#111827] hover:underline"
              >
                Open Tasks →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <p className="text-[11px] text-[#6B7280]">My Open Tasks</p>
                <p className="mt-1 text-lg font-bold text-[#111827]">
                  {signals.myWork.myTasksCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <p className="text-[11px] text-[#6B7280]">Pending Reviews</p>
                <p className="mt-1 text-lg font-bold text-[#111827]">
                  {signals.myWork.myPendingReviewsCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <p className="text-[11px] text-[#6B7280]">Assigned Projects</p>
                <p className="mt-1 text-lg font-bold text-[#111827]">
                  {signals.myWork.myAssignedProjectsCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <p className="text-[11px] text-[#6B7280]">Upcoming Meetings</p>
                <p className="mt-1 text-lg font-bold text-[#111827]">
                  {signals.myWork.myUpcomingMeetingsCount}
                </p>
              </div>
            </div>
            {signals.myWork.myTasks.length > 0 ? (
              <div className="mt-3 divide-y divide-[#F3F4F6]">
                {signals.myWork.myTasks.slice(0, 4).map((t) => (
                  <Link
                    key={t.id}
                    href={`/admin/tasks?taskId=${encodeURIComponent(t.id)}`}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-[#F9FAFB]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#111827]">
                        {t.title}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {t.projectName ?? "Internal"} ·{" "}
                        {t.dueDate ? formatShortDate(t.dueDate) : "No due date"}
                      </p>
                    </div>
                    <StatusPill status={t.status} />
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <h2 className="text-sm font-bold text-[#111827]">Workflow Pulse</h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Active commercial &amp; delivery checkpoints
            </p>
            <div className="mt-4 space-y-2.5 text-xs">
              <Link
                href="/admin/proposals"
                className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 hover:bg-[#F3F4F6]"
              >
                <span className="text-[#4B5563]">Pending Proposals</span>
                <span className="font-bold text-[#111827]">
                  {signals.pendingProposalsCount}
                </span>
              </Link>
              <Link
                href="/admin/projects"
                className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 hover:bg-[#F3F4F6]"
              >
                <span className="text-[#4B5563]">Pending Milestones</span>
                <span className="font-bold text-[#111827]">
                  {signals.pendingMilestonesCount}
                </span>
              </Link>
              <Link
                href="/admin/tasks"
                className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 hover:bg-[#F3F4F6]"
              >
                <span className="text-[#4B5563]">Tasks In Review</span>
                <span className="font-bold text-[#111827]">
                  {signals.tasksInReviewCount}
                </span>
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* 3. Visual Health Snapshots (CRM Pipeline + Monthly Financial Pulse) */}
      {data.visibility.leads || data.visibility.finance ? (
        <div
          className={cn(
            "grid gap-6",
            data.visibility.leads && data.visibility.finance
              ? "lg:grid-cols-2"
              : "lg:grid-cols-1"
          )}
        >
          {data.visibility.leads ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Pipeline &amp; Client Balance
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Current spread from fresh enquiries to active clients
                  </p>
                </div>
                <Link
                  href="/admin/leads"
                  className="text-xs font-semibold text-[#111827] hover:underline"
                >
                  Open Pipeline
                </Link>
              </div>

              <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                {data.kpis.newLeads > 0 ? (
                  <div
                    className="h-full bg-[#7EAEE0]"
                    style={{ width: `${newLeadPct}%` }}
                  />
                ) : null}
                {data.kpis.qualifiedLeads > 0 ? (
                  <div
                    className="h-full bg-[#9E95CE]"
                    style={{ width: `${pipelineLeadPct}%` }}
                  />
                ) : null}
                {data.visibility.clients && data.kpis.activeClients > 0 ? (
                  <div
                    className="h-full bg-[#7FB8A3]"
                    style={{ width: `${activeClientPct}%` }}
                  />
                ) : null}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                    <span className="size-2 rounded-full bg-[#7EAEE0]" />
                    <span>New Enquiries</span>
                  </p>
                  <p className="mt-1 text-base font-bold text-[#111827]">
                    {data.kpis.newLeads}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                    <span className="size-2 rounded-full bg-[#9E95CE]" />
                    <span>In Pipeline</span>
                  </p>
                  <p className="mt-1 text-base font-bold text-[#111827]">
                    {data.kpis.qualifiedLeads}
                  </p>
                </div>
                {data.visibility.clients ? (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                      <span className="size-2 rounded-full bg-[#7FB8A3]" />
                      <span>Active Clients</span>
                    </p>
                    <p className="mt-1 text-base font-bold text-[#111827]">
                      {data.kpis.activeClients}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {data.visibility.finance ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Monthly Cash Flow Pulse
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Cleared collections vs. expenses &amp; open receivables
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    data.kpis.netOperatingResult >= 0
                      ? "border-[#B8D8CC] bg-[#EAF6F1] text-[#111827]"
                      : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                  )}
                >
                  {data.kpis.netOperatingResult >= 0 ? "Positive" : "Deficit"}
                </span>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                {[
                  {
                    label: "Collected Revenue",
                    amount: data.kpis.monthlyRevenue,
                    barClass: "bg-[#7FB8A3]",
                  },
                  {
                    label: "Expenses & Payroll",
                    amount: data.kpis.monthlyExpenses,
                    barClass: "bg-[#9E95CE]",
                  },
                  {
                    label: "Open Receivables",
                    amount: data.kpis.outstandingPayments,
                    barClass: "bg-[#7EAEE0]",
                  },
                ].map((item) => {
                  const pct =
                    item.amount > 0
                      ? Math.max(4, Math.round((item.amount / financeMax) * 100))
                      : 0;
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#4B5563]">
                          {item.label}
                        </span>
                        <span className="font-bold text-[#111827]">
                          {formatINR(item.amount)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                        <div
                          className={cn("h-full rounded-full", item.barClass)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 4. Interactive Workspace Focus Tabs */}
      {visibleTabs.length > 2 ? (
        <div
          role="tablist"
          aria-label="Filter dashboard sections"
          className="flex flex-wrap items-center gap-2"
        >
          {visibleTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-[#A5D1C1] bg-[#DDF2EA] text-[#111827]"
                    : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#111827] hover:text-[#111827]"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 5. Interactive Operational Panels */}
      <div className="grid gap-6 lg:grid-cols-2">
        {showCrmPanels ? (
          <SectionCard
            title="Recent Enquiries"
            subtitle="Latest inbound website and sales pipeline leads"
            actionHref="/admin/leads"
            actionLabel="Open Leads"
          >
            {data.recentEnquiries.length > 0 ? (
              <div className="divide-y divide-[#F3F4F6]">
                {data.recentEnquiries.map((lead) => (
                  <Link
                    key={lead.id}
                    href={`/admin/leads/${lead.id}`}
                    className="group -mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-3 transition-colors first:pt-2 last:pb-2 hover:bg-[#F9FAFB]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#111827] group-hover:underline">
                        {lead.fullName}
                        {lead.businessName ? (
                          <span className="font-normal text-[#6B7280]">
                            {" "}
                            · {lead.businessName}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                        {lead.leadCode}
                        {lead.interestedServiceText
                          ? ` · ${lead.interestedServiceText}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusPill status={lead.status} />
                      <span className="text-[11px] text-[#9CA3AF]">
                        {formatShortDate(lead.enquiryDate)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyNotice message="No leads recorded yet. Inbound /contact enquiries will appear here automatically." />
            )}
          </SectionCard>
        ) : null}

        {showCrmPanels ? (
          <SectionCard
            title="Upcoming Follow-Ups & Meetings"
            subtitle="Scheduled sales touchpoints and discovery calls"
            actionHref="/admin/leads"
            actionLabel="Manage Follow-Ups"
          >
            {data.upcomingFollowUps.length > 0 ||
            data.upcomingMeetings.length > 0 ? (
              <div className="space-y-4">
                {data.upcomingMeetings.length > 0 ? (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                      <CalendarClock className="size-3.5 text-[#7FB8A3]" />
                      <span>Scheduled Meetings</span>
                    </p>
                    <div className="space-y-2">
                      {data.upcomingMeetings.map((meeting) => (
                        <div
                          key={meeting.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE9F8] bg-[#F2F7FD] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827]">
                              {meeting.subject}
                            </p>
                            <p className="truncate text-[11px] text-[#4B5563]">
                              With {meeting.leadName}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-[#111827]">
                            {formatShortDate(meeting.scheduledAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {data.upcomingFollowUps.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                      Next Follow-Ups
                    </p>
                    <div className="divide-y divide-[#F3F4F6]">
                      {data.upcomingFollowUps.map((item) => (
                        <Link
                          key={item.id}
                          href={`/admin/leads/${item.id}`}
                          className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-[#F9FAFB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827] group-hover:underline">
                              {item.fullName}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {item.leadCode}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <StatusPill status={item.status} />
                            <span className="text-xs text-[#4B5563]">
                              {formatShortDate(item.followUpDate)}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyNotice message="No upcoming follow-ups or meetings scheduled right now." />
            )}
          </SectionCard>
        ) : null}

        {showDeliveryPanels && data.visibility.projects ? (
          <SectionCard
            title="Project Delivery Progress"
            subtitle="Active client projects and completion progress"
            actionHref="/admin/projects"
            actionLabel="View Projects"
          >
            {data.projectProgress.length > 0 ? (
              <div className="space-y-3">
                {data.projectProgress.map((project) => {
                  const pct = Math.min(
                    100,
                    Math.max(0, project.progressPercent)
                  );
                  return (
                    <Link
                      key={project.id}
                      href={`/admin/projects/${project.id}`}
                      className="group -mx-2 block space-y-2 rounded-lg p-2 transition-colors hover:bg-[#F9FAFB]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#111827] group-hover:underline">
                            {project.name}
                          </p>
                          <p className="truncate text-xs text-[#6B7280]">
                            {project.projectCode} · {project.clientName} · Due{" "}
                            {formatShortDate(project.dueDate)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusPill status={project.status} />
                          <span className="text-xs font-bold text-[#111827]">
                            {pct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                        <div
                          className="h-full rounded-full bg-[#7FB8A3] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyNotice message="No active delivery projects found yet." />
            )}
          </SectionCard>
        ) : null}

        {showDeliveryPanels && data.visibility.tasks ? (
          <SectionCard
            title="Overdue Tasks"
            subtitle="Open tasks past due date requiring immediate follow-through"
            actionHref="/admin/tasks"
            actionLabel="Open Task Board"
          >
            {data.overdueTasks.length > 0 ? (
              <div className="divide-y divide-[#F3F4F6]">
                {data.overdueTasks.map((task) => (
                  <Link
                    key={task.id}
                    href="/admin/tasks"
                    className="group -mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-[#F9FAFB]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#111827] group-hover:underline">
                        {task.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                        {task.projectName ?? "General"} ·{" "}
                        {task.assigneeName ?? "Unassigned"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusPill status={task.priority} />
                      <span className="text-[11px] font-semibold text-[#B91C1C]">
                        Due {formatShortDate(task.dueDate)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyNotice message="All active tasks are on schedule — zero overdue tasks." />
            )}
          </SectionCard>
        ) : null}

        {showDeliveryPanels && data.visibility.team ? (
          <SectionCard
            title="Team Performance Snapshot"
            subtitle="Open vs. completed tasks across active team members"
            actionHref="/admin/team"
            actionLabel="Manage Team"
          >
            {data.teamPerformance.length > 0 ? (
              <div className="divide-y divide-[#F3F4F6]">
                {data.teamPerformance.map((member) => {
                  const total =
                    member.openTasksCount + member.completedTasksCount;
                  const donePct =
                    total > 0
                      ? Math.round((member.completedTasksCount / total) * 100)
                      : 0;

                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F1EFFA] text-xs font-semibold text-[#111827]">
                          <Users className="size-3.5 text-[#5B5294]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#111827]">
                            {member.fullName}
                          </p>
                          <p className="truncate text-xs text-[#6B7280]">
                            {member.departmentName}
                          </p>
                          {total > 0 ? (
                            <div className="mt-1.5 h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-[#EBF3FC]">
                              <div
                                className="h-full rounded-full bg-[#7FB8A3]"
                                style={{ width: `${donePct}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-xs">
                        <span className="rounded-md border border-[#BFD7ED] bg-[#EBF3FC] px-2 py-1 font-semibold text-[#111827]">
                          {member.openTasksCount} open
                        </span>
                        <span className="rounded-md border border-[#B8D8CC] bg-[#EAF6F1] px-2 py-1 font-semibold text-[#111827]">
                          {member.completedTasksCount} done
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyNotice message="No active employee profiles recorded yet." />
            )}
          </SectionCard>
        ) : null}

        {showFinancePanels ? (
          <SectionCard
            title="Recent Invoices & Payments"
            subtitle="Financial receivables and cleared client payments"
            actionHref="/admin/finance"
            actionLabel="Open Finance"
          >
            {data.recentInvoices.length > 0 || data.recentPayments.length > 0 ? (
              <div className="space-y-4">
                {data.recentInvoices.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                      Latest Invoices
                    </p>
                    <div className="divide-y divide-[#F3F4F6]">
                      {data.recentInvoices.map((inv) => (
                        <Link
                          key={inv.id}
                          href={`/admin/invoices/${inv.id}`}
                          className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-[#F9FAFB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827] group-hover:underline">
                              {inv.invoiceNumber} · {inv.clientName}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              Total {formatINR(inv.totalAmount)} · Due{" "}
                              {formatShortDate(inv.dueDate)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <StatusPill status={inv.status} />
                            <span className="text-xs font-bold text-[#111827]">
                              {formatINR(inv.balanceDue)}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}

                {data.recentPayments.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                      Recent Cleared Payments
                    </p>
                    <div className="divide-y divide-[#F3F4F6]">
                      {data.recentPayments.map((pmt) => (
                        <Link
                          key={pmt.id}
                          href="/admin/payments"
                          className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-[#F9FAFB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827] group-hover:underline">
                              {pmt.paymentNumber} · {pmt.clientName}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {pmt.paymentMethod} ·{" "}
                              {formatShortDate(pmt.paymentDate)}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-[#3E7B65]">
                            +{formatINR(pmt.amount)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyNotice message="No invoices or cleared client payments recorded yet." />
            )}
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
