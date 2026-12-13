export type ServiceCategoryValue =
  | "DIGITAL_MARKETING"
  | "BUSINESS_MANAGEMENT"
  | "TECHNOLOGY_DEVELOPMENT";

export type PriorityValue = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export const WORKFLOW_TRIGGER_EVENTS = [
  "enquiry.received",
  "lead.status_changed",
  "lead.qualified",
  "meeting.scheduled",
  "meeting.completed",
  "proposal.created",
  "proposal.sent",
  "proposal.accepted",
  "proposal.rejected",
  "contract.signed",
  "client.created",
  "onboarding.completed",
  "project.created",
  "milestone.completed",
  "task.assigned",
  "task.submitted_for_review",
  "task.approved",
  "task.changes_requested",
  "invoice.generated",
  "payment.received",
  "invoice.overdue",
  "contract.expiring",
] as const;

export type WorkflowTriggerEvent = (typeof WORKFLOW_TRIGGER_EVENTS)[number];

export interface OnboardingTemplateItem {
  title: string;
  description: string;
  category: string;
  isRequired: boolean;
}

export interface TaskTemplateItem {
  title: string;
  description: string;
  priority: PriorityValue;
  estimatedMinutes: number;
  offsetDaysDue: number;
}

export interface MilestoneTemplateItem {
  title: string;
  description: string;
  offsetDaysDue: number;
  isBillable?: boolean;
  tasks: TaskTemplateItem[];
}

export interface ServiceWorkflowTemplateConfig {
  milestones: MilestoneTemplateItem[];
}

export const DEFAULT_ONBOARDING_ITEMS: readonly OnboardingTemplateItem[] = [
  {
    title: "Verify client information",
    description: "Confirm legal company name, billing contact, GST/tax info, and address.",
    category: "Client Setup",
    isRequired: true,
  },
  {
    title: "Confirm services",
    description: "Verify subscribed services, packages, and billing cadence.",
    category: "Commercial",
    isRequired: true,
  },
  {
    title: "Confirm agreed scope",
    description: "Review deliverables list and out-of-scope boundaries from proposal.",
    category: "Commercial",
    isRequired: true,
  },
  {
    title: "Confirm payment terms",
    description: "Confirm advance/retainer schedule, due dates, and invoicing contacts.",
    category: "Finance",
    isRequired: true,
  },
  {
    title: "Obtain required documents",
    description: "Collect NDA, signed agreement, or KYC verification documents in Document Vault.",
    category: "Compliance",
    isRequired: true,
  },
  {
    title: "Collect brand assets",
    description: "Gather logo files, typography, brand guidelines, and visual references.",
    category: "Assets",
    isRequired: false,
  },
  {
    title: "Collect required access details securely",
    description: "Obtain domain/hosting, ad accounts, CRM, analytics, or repository access.",
    category: "Access",
    isRequired: true,
  },
  {
    title: "Confirm communication channel",
    description: "Establish Slack/WhatsApp/Email cadence and primary client stakeholder.",
    category: "Communication",
    isRequired: true,
  },
  {
    title: "Assign account manager",
    description: "Confirm primary YUGCREST Account Manager responsible for delivery.",
    category: "Ownership",
    isRequired: true,
  },
  {
    title: "Confirm project requirements",
    description: "Finalize technical/marketing kickoff brief and target delivery dates.",
    category: "Kickoff",
    isRequired: true,
  },
];

export const DEFAULT_SERVICE_TEMPLATES_BY_CATEGORY: Record<
  ServiceCategoryValue,
  ServiceWorkflowTemplateConfig
> = {
  TECHNOLOGY_DEVELOPMENT: {
    milestones: [
      {
        title: "Discovery and requirements",
        description: "Capture functional specs, integrations, and architecture baseline.",
        offsetDaysDue: 5,
        isBillable: true,
        tasks: [
          {
            title: "Stakeholder discovery & scope breakdown",
            description: "Document core user journeys, edge cases, and technical dependencies.",
            priority: "HIGH",
            estimatedMinutes: 180,
            offsetDaysDue: 3,
          },
          {
            title: "Architecture & data model sign-off",
            description: "Finalize tech architecture, integration endpoints, and delivery schedule.",
            priority: "HIGH",
            estimatedMinutes: 120,
            offsetDaysDue: 5,
          },
        ],
      },
      {
        title: "UI/UX design",
        description: "Wireframes, component hierarchy, and responsive interface design.",
        offsetDaysDue: 12,
        tasks: [
          {
            title: "Information architecture & wireframes",
            description: "Create page structure and key workflow wireframes for review.",
            priority: "MEDIUM",
            estimatedMinutes: 240,
            offsetDaysDue: 8,
          },
          {
            title: "Visual UI screens & design tokens",
            description: "Prepare responsive UI screens matching client brand guidelines.",
            priority: "MEDIUM",
            estimatedMinutes: 300,
            offsetDaysDue: 12,
          },
        ],
      },
      {
        title: "Development",
        description: "Core application build, backend APIs, and third-party integrations.",
        offsetDaysDue: 24,
        tasks: [
          {
            title: "Frontend implementation & state wiring",
            description: "Build responsive pages, forms, and interactive workflows.",
            priority: "HIGH",
            estimatedMinutes: 480,
            offsetDaysDue: 20,
          },
          {
            title: "Backend APIs, persistence & security controls",
            description: "Implement validation, RBAC, database queries, and webhooks.",
            priority: "HIGH",
            estimatedMinutes: 480,
            offsetDaysDue: 24,
          },
        ],
      },
      {
        title: "Testing",
        description: "Functional QA, responsive checks, and regression validation.",
        offsetDaysDue: 28,
        tasks: [
          {
            title: "End-to-end QA & cross-browser verification",
            description: "Verify critical user flows, validations, and mobile breakpoints.",
            priority: "HIGH",
            estimatedMinutes: 180,
            offsetDaysDue: 28,
          },
        ],
      },
      {
        title: "Client review",
        description: "Staging demo and stakeholder feedback resolution.",
        offsetDaysDue: 32,
        tasks: [
          {
            title: "Staging walkthrough & feedback revisions",
            description: "Present staging build to client and resolve approved refinements.",
            priority: "MEDIUM",
            estimatedMinutes: 180,
            offsetDaysDue: 32,
          },
        ],
      },
      {
        title: "Deployment",
        description: "Production release, SSL, monitoring, and launch smoke tests.",
        offsetDaysDue: 35,
        isBillable: true,
        tasks: [
          {
            title: "Production cutover & launch smoke check",
            description: "Deploy release, verify DNS/SSL, analytics, and error tracking.",
            priority: "URGENT",
            estimatedMinutes: 120,
            offsetDaysDue: 35,
          },
        ],
      },
      {
        title: "Handover",
        description: "Client training, credentials transfer, and documentation handover.",
        offsetDaysDue: 38,
        tasks: [
          {
            title: "Runbook documentation & admin walkthrough",
            description: "Deliver handover guide and train client operators.",
            priority: "LOW",
            estimatedMinutes: 90,
            offsetDaysDue: 38,
          },
        ],
      },
    ],
  },
  DIGITAL_MARKETING: {
    milestones: [
      {
        title: "Account audit & tracking setup",
        description: "Audit ad accounts, pixels, GA4 events, and UTM attribution.",
        offsetDaysDue: 4,
        tasks: [
          {
            title: "Conversion pixel, GA4 & UTM verification",
            description: "Configure and verify lead/purchase events across ad platforms.",
            priority: "HIGH",
            estimatedMinutes: 150,
            offsetDaysDue: 4,
          },
        ],
      },
      {
        title: "Audience research & media plan",
        description: "Define target personas, keywords, channel mix, and ad budget allocation.",
        offsetDaysDue: 8,
        isBillable: true,
        tasks: [
          {
            title: "ICP segmentation & channel budget blueprint",
            description: "Finalize audience cohorts, keyword clusters, and CPL targets.",
            priority: "HIGH",
            estimatedMinutes: 180,
            offsetDaysDue: 8,
          },
        ],
      },
      {
        title: "Creative & copy production",
        description: "Produce ad creatives, hooks, primary text, and landing assets.",
        offsetDaysDue: 14,
        tasks: [
          {
            title: "Ad creative batch & conversion copywriting",
            description: "Create initial creative variations and get client approval.",
            priority: "MEDIUM",
            estimatedMinutes: 240,
            offsetDaysDue: 14,
          },
        ],
      },
      {
        title: "Campaign launch",
        description: "Traffic campaigns across Meta/Google/LinkedIn and verify lead capture.",
        offsetDaysDue: 18,
        tasks: [
          {
            title: "Campaign trafficking & CRM lead routing QA",
            description: "Publish campaigns and confirm enquiries flow cleanly into CRM.",
            priority: "URGENT",
            estimatedMinutes: 120,
            offsetDaysDue: 18,
          },
        ],
      },
      {
        title: "Optimization & A/B testing",
        description: "Monitor CTR, CPC, CPL, pause underperformers, and scale winners.",
        offsetDaysDue: 28,
        tasks: [
          {
            title: "Bi-weekly bid, audience & creative optimization",
            description: "Review metrics and refresh creatives based on real CPA/ROAS.",
            priority: "MEDIUM",
            estimatedMinutes: 150,
            offsetDaysDue: 28,
          },
        ],
      },
      {
        title: "Monthly performance reporting",
        description: "Compile executive metrics report and next-month growth plan.",
        offsetDaysDue: 30,
        isBillable: true,
        tasks: [
          {
            title: "Client growth & attribution summary report",
            description: "Summarize ad spend, leads, CPL, conversions, and action plan.",
            priority: "MEDIUM",
            estimatedMinutes: 120,
            offsetDaysDue: 30,
          },
        ],
      },
    ],
  },
  BUSINESS_MANAGEMENT: {
    milestones: [
      {
        title: "Operations & workflow audit",
        description: "Map current lead intake, sales pipeline, handoffs, and reporting.",
        offsetDaysDue: 5,
        tasks: [
          {
            title: "Current-state process & bottleneck audit",
            description: "Interview stakeholders and audit existing tools and handoffs.",
            priority: "HIGH",
            estimatedMinutes: 180,
            offsetDaysDue: 5,
          },
        ],
      },
      {
        title: "SOP & pipeline architecture",
        description: "Design standardized CRM stages, SLAs, roles, and reporting KPIs.",
        offsetDaysDue: 12,
        isBillable: true,
        tasks: [
          {
            title: "Target operating blueprint & SOP playbook",
            description: "Define stage exit criteria, escalation rules, and KPI definitions.",
            priority: "HIGH",
            estimatedMinutes: 240,
            offsetDaysDue: 12,
          },
        ],
      },
      {
        title: "System configuration & automation",
        description: "Implement CRM stages, follow-up rules, templates, and dashboards.",
        offsetDaysDue: 20,
        tasks: [
          {
            title: "Configure CRM stages, reminders & reporting views",
            description: "Set up production pipelines, user roles, and SLA alerts.",
            priority: "HIGH",
            estimatedMinutes: 300,
            offsetDaysDue: 20,
          },
        ],
      },
      {
        title: "Team enablement & UAT",
        description: "Conduct team training and test end-to-end operational workflows.",
        offsetDaysDue: 25,
        tasks: [
          {
            title: "Team walkthrough & workflow UAT sign-off",
            description: "Run live scenario validation with client sales/ops team.",
            priority: "MEDIUM",
            estimatedMinutes: 120,
            offsetDaysDue: 25,
          },
        ],
      },
      {
        title: "Go-live & governance review",
        description: "Review adoption metrics and refine operational automations.",
        offsetDaysDue: 30,
        isBillable: true,
        tasks: [
          {
            title: "Post-launch KPI & adoption governance check",
            description: "Audit SLA compliance and hand over governance scorecard.",
            priority: "LOW",
            estimatedMinutes: 90,
            offsetDaysDue: 30,
          },
        ],
      },
    ],
  },
};

export interface DefaultWorkflowRuleSeed {
  key: string;
  name: string;
  description: string;
  category: string;
  triggerEvent: WorkflowTriggerEvent;
  isEnabled: boolean;
  conditions: Record<string, unknown>;
  actions: Record<string, unknown>;
  notificationConfig: Record<string, unknown>;
}

export const DEFAULT_WORKFLOW_RULES: readonly DefaultWorkflowRuleSeed[] = [
  {
    key: "enquiry_auto_follow_up",
    name: "Website Enquiry Follow-Up & Sales Routing",
    description:
      "Schedules initial sales follow-up SLA reminder and notifies sales team when a new website enquiry arrives.",
    category: "CRM",
    triggerEvent: "enquiry.received",
    isEnabled: true,
    conditions: { requireActiveAssignee: false },
    actions: { setFollowUpHours: 24, autoAssignSales: true },
    notificationConfig: { notifySales: true, notifyAccountManager: false },
  },
  {
    key: "meeting_scheduled_sync",
    name: "Meeting Scheduled Sync & Reminder",
    description:
      "Logs scheduled meetings to the lead timeline, sets next follow-up date, and notifies organizer.",
    category: "CRM",
    triggerEvent: "meeting.scheduled",
    isEnabled: true,
    conditions: {},
    actions: { logLeadActivity: true, syncLeadFollowUp: true },
    notificationConfig: { notifyOrganizer: true },
  },
  {
    key: "proposal_accepted_client_onboarding",
    name: "Proposal Accepted -> Client & Onboarding",
    description:
      "Marks lead as Won, creates or links the Client idempotently, attaches proposal services, and creates an onboarding checklist.",
    category: "Commercial",
    triggerEvent: "proposal.accepted",
    isEnabled: true,
    conditions: { requireAcceptedStatus: true, preventDuplicateClient: true },
    actions: {
      markLeadWon: true,
      createOrLinkClient: true,
      createOnboardingChecklist: true,
    },
    notificationConfig: { notifyAccountManager: true, notifyOwners: true },
  },
  {
    key: "contract_signed_project_check",
    name: "Contract Signed -> Activate Services & Project Check",
    description:
      "Activates contracted client services and creates the delivery project if client onboarding is already completed.",
    category: "Commercial",
    triggerEvent: "contract.signed",
    isEnabled: true,
    conditions: { requireCompletedOnboarding: true, preventDuplicateProject: true },
    actions: { activateClientServices: true, autoCreateProjectIfReady: true },
    notificationConfig: { notifyAccountManager: true },
  },
  {
    key: "client_created_onboarding",
    name: "Client Created -> Generate Onboarding Checklist",
    description:
      "Generates the 10-step configurable onboarding checklist automatically whenever a client is created.",
    category: "Onboarding",
    triggerEvent: "client.created",
    isEnabled: true,
    conditions: { preventDuplicateOnboarding: true },
    actions: { generateDefaultOnboardingItems: true },
    notificationConfig: { notifyAccountManager: true },
  },
  {
    key: "onboarding_completed_create_project",
    name: "Onboarding Completed -> Auto-Create Project",
    description:
      "Verifies required prerequisites (including signed contract if enabled) and automatically creates the delivery project.",
    category: "Delivery",
    triggerEvent: "onboarding.completed",
    isEnabled: true,
    conditions: {
      requireAllRequiredItemsCompleted: true,
      enforceSignedContractSetting: true,
      preventDuplicateProject: true,
    },
    actions: { createProjectFromEngagement: true, linkAcceptedProposal: true },
    notificationConfig: { notifyProjectManager: true, notifyOwners: true },
  },
  {
    key: "project_created_apply_templates",
    name: "Project Created -> Generate Milestones & Tasks",
    description:
      "Generates service-specific milestones and initial kickoff tasks automatically from configured Service templates.",
    category: "Delivery",
    triggerEvent: "project.created",
    isEnabled: true,
    conditions: { onlyWhenEmptyMilestones: true },
    actions: { generateMilestonesFromTemplate: true, generateTasksFromTemplate: true },
    notificationConfig: { notifyProjectManager: true },
  },
  {
    key: "task_submitted_review_notify",
    name: "Task Submitted for Review -> Notify Reviewer",
    description:
      "Records review submission timestamp and sends an actionable notification to the designated reviewer or project manager.",
    category: "Delivery",
    triggerEvent: "task.submitted_for_review",
    isEnabled: true,
    conditions: { requireReviewStatus: true },
    actions: { notifyReviewer: true, recordAudit: true },
    notificationConfig: { notifyReviewer: true },
  },
  {
    key: "task_approved_sync_progress",
    name: "Task Approved -> Sync Milestone & Project Progress",
    description:
      "Recalculates parent milestone status and project completion percentage upon human approval.",
    category: "Delivery",
    triggerEvent: "task.approved",
    isEnabled: true,
    conditions: {},
    actions: { recalculateMilestoneStatus: true, recalculateProjectProgress: true },
    notificationConfig: { notifyAssignee: true },
  },
  {
    key: "task_changes_requested_notify",
    name: "Task Changes Requested -> Notify Assignee",
    description:
      "Notifies the task assignee with reviewer feedback and keeps project/milestone completion accurate.",
    category: "Delivery",
    triggerEvent: "task.changes_requested",
    isEnabled: true,
    conditions: {},
    actions: { recalculateMilestoneStatus: true, recalculateProjectProgress: true },
    notificationConfig: { notifyAssignee: true },
  },
  {
    key: "payment_received_sync_notify",
    name: "Payment Received -> Notify Finance & Account Team",
    description:
      "Logs payment milestone to timelines and notifies Finance Manager, Owner, and Client Account Manager.",
    category: "Finance",
    triggerEvent: "payment.received",
    isEnabled: true,
    conditions: {},
    actions: { notifyFinanceAndAccountManager: true, recordAudit: true },
    notificationConfig: { notifyFinance: true, notifyAccountManager: true },
  },
];

export const DEFAULT_AGENCY_SETTING_RECORDS = [
  {
    key: "require_signed_contract_for_project",
    value: { enabled: false },
    description:
      "When enabled, automated project creation after onboarding waits until the client has a signed/active contract (can be overridden by Owner/Admin).",
  },
  {
    key: "auto_assign_website_enquiries",
    value: { enabled: true, defaultFollowUpHours: 24 },
    description:
      "Automatically sets initial follow-up reminder window and routes new website enquiries to active Sales Executives.",
  },
  {
    key: "default_onboarding_template",
    value: { items: DEFAULT_ONBOARDING_ITEMS },
    description:
      "Default onboarding checklist items generated whenever a new client is created.",
  },
] as const;

export function parseServiceWorkflowTemplate(
  raw: unknown,
  category: ServiceCategoryValue
): ServiceWorkflowTemplateConfig {
  if (
    raw &&
    typeof raw === "object" &&
    "milestones" in raw &&
    Array.isArray((raw as { milestones: unknown }).milestones) &&
    (raw as { milestones: unknown[] }).milestones.length > 0
  ) {
    return raw as ServiceWorkflowTemplateConfig;
  }
  return DEFAULT_SERVICE_TEMPLATES_BY_CATEGORY[category];
}
