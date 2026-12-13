-- CreateEnum
CREATE TYPE "MeetingMethod" AS ENUM ('GOOGLE_MEET', 'ZOOM', 'PHONE', 'IN_PERSON', 'WHATSAPP', 'OTHER');

-- CreateEnum
CREATE TYPE "MeetingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OnboardingStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERRIDDEN');

-- CreateEnum
CREATE TYPE "DataSourceType" AS ENUM ('MANUAL', 'PLATFORM_INTEGRATION');

-- CreateEnum
CREATE TYPE "WorkflowEventStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "WorkflowExecutionStatus" AS ENUM ('SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "SeoItemType" AS ENUM ('KEYWORD', 'SITE_AUDIT', 'CONTENT_OPTIMIZATION', 'REPORT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "InvoiceStatus" ADD VALUE 'DRAFT';
ALTER TYPE "InvoiceStatus" ADD VALUE 'ISSUED';

-- AlterEnum
ALTER TYPE "ProjectStatus" ADD VALUE 'PLANNING';

-- AlterEnum
ALTER TYPE "ProposalStatus" ADD VALUE 'REVISED';

-- AlterEnum
ALTER TYPE "TaskStatus" ADD VALUE 'CHANGES_REQUESTED';

-- AlterTable
ALTER TABLE "campaign_metrics" ADD COLUMN     "dataSource" "DataSourceType" NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "assignedToId" TEXT;

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "renewalTerms" TEXT,
ADD COLUMN     "signedDocumentUrl" TEXT;

-- AlterTable
ALTER TABLE "creatives" ADD COLUMN     "assignedToId" TEXT;

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "managerId" TEXT;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "issuedAt" TIMESTAMP(3),
ADD COLUMN     "milestoneId" TEXT,
ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "projectId" TEXT;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "actionUrl" TEXT,
ADD COLUMN     "priority" "PriorityLevel" NOT NULL DEFAULT 'MEDIUM';

-- AlterTable
ALTER TABLE "project_milestones" ADD COLUMN     "billingAmount" DECIMAL(12,2),
ADD COLUMN     "isBillable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "agreedDeliverables" JSONB,
ADD COLUMN     "contractId" TEXT,
ADD COLUMN     "proposalId" TEXT,
ADD COLUMN     "timelineLabel" TEXT;

-- AlterTable
ALTER TABLE "proposals" ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "revisionOfId" TEXT,
ADD COLUMN     "termsAndConditions" TEXT;

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "durationLabel" TEXT,
ADD COLUMN     "workflowConfig" JSONB;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "actualMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reviewFeedback" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewerId" TEXT,
ADD COLUMN     "submittedForReviewAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notificationPreferences" JSONB;

-- CreateTable
CREATE TABLE "agency_settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetings" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "leadId" TEXT,
    "clientId" TEXT,
    "organizerId" TEXT,
    "createdByUserId" TEXT,
    "meetingMethod" "MeetingMethod" NOT NULL DEFAULT 'GOOGLE_MEET',
    "meetingLink" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "participants" JSONB,
    "agenda" TEXT,
    "notes" TEXT,
    "decisions" TEXT,
    "nextAction" TEXT,
    "followUpDate" TIMESTAMP(3),
    "status" "MeetingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_onboardings" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "proposalId" TEXT,
    "contractId" TEXT,
    "projectId" TEXT,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "overrideReason" TEXT,
    "overriddenByUserId" TEXT,
    "overriddenAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_onboardings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_items" (
    "id" TEXT NOT NULL,
    "onboardingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "completedByUserId" TEXT,
    "assigneeId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "onboarding_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_rules" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "triggerEvent" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "conditions" JSONB,
    "actions" JSONB,
    "notificationConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_events" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB,
    "actorUserId" TEXT,
    "status" "WorkflowEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_executions" (
    "id" TEXT NOT NULL,
    "workflowRuleId" TEXT NOT NULL,
    "workflowEventId" TEXT,
    "triggerEvent" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" "WorkflowExecutionStatus" NOT NULL,
    "summary" TEXT NOT NULL,
    "actionsPerformed" JSONB,
    "errorMessage" TEXT,
    "retriedFromId" TEXT,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seo_audit_items" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "campaignId" TEXT,
    "itemType" "SeoItemType" NOT NULL DEFAULT 'KEYWORD',
    "title" TEXT NOT NULL,
    "targetUrl" TEXT,
    "keyword" TEXT,
    "currentRank" INTEGER,
    "targetRank" INTEGER,
    "auditScore" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seo_audit_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agency_settings_key_key" ON "agency_settings"("key");

-- CreateIndex
CREATE INDEX "meetings_leadId_scheduledAt_idx" ON "meetings"("leadId", "scheduledAt");

-- CreateIndex
CREATE INDEX "meetings_clientId_scheduledAt_idx" ON "meetings"("clientId", "scheduledAt");

-- CreateIndex
CREATE INDEX "meetings_organizerId_status_scheduledAt_idx" ON "meetings"("organizerId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "meetings_status_scheduledAt_idx" ON "meetings"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "client_onboardings_projectId_key" ON "client_onboardings"("projectId");

-- CreateIndex
CREATE INDEX "client_onboardings_clientId_status_idx" ON "client_onboardings"("clientId", "status");

-- CreateIndex
CREATE INDEX "client_onboardings_proposalId_idx" ON "client_onboardings"("proposalId");

-- CreateIndex
CREATE INDEX "onboarding_items_onboardingId_sortOrder_idx" ON "onboarding_items"("onboardingId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_rules_key_key" ON "workflow_rules"("key");

-- CreateIndex
CREATE INDEX "workflow_rules_triggerEvent_isEnabled_idx" ON "workflow_rules"("triggerEvent", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_events_idempotencyKey_key" ON "workflow_events"("idempotencyKey");

-- CreateIndex
CREATE INDEX "workflow_events_eventKey_status_idx" ON "workflow_events"("eventKey", "status");

-- CreateIndex
CREATE INDEX "workflow_events_entityType_entityId_idx" ON "workflow_events"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "workflow_executions_workflowRuleId_executedAt_idx" ON "workflow_executions"("workflowRuleId", "executedAt");

-- CreateIndex
CREATE INDEX "workflow_executions_status_executedAt_idx" ON "workflow_executions"("status", "executedAt");

-- CreateIndex
CREATE INDEX "workflow_executions_entityType_entityId_idx" ON "workflow_executions"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "seo_audit_items_clientId_itemType_idx" ON "seo_audit_items"("clientId", "itemType");

-- CreateIndex
CREATE INDEX "seo_audit_items_campaignId_idx" ON "seo_audit_items"("campaignId");

-- CreateIndex
CREATE INDEX "campaigns_assignedToId_idx" ON "campaigns"("assignedToId");

-- CreateIndex
CREATE INDEX "creatives_assignedToId_idx" ON "creatives"("assignedToId");

-- CreateIndex
CREATE INDEX "employees_managerId_idx" ON "employees"("managerId");

-- CreateIndex
CREATE INDEX "invoices_projectId_idx" ON "invoices"("projectId");

-- CreateIndex
CREATE INDEX "projects_proposalId_idx" ON "projects"("proposalId");

-- CreateIndex
CREATE INDEX "projects_contractId_idx" ON "projects"("contractId");

-- CreateIndex
CREATE INDEX "tasks_reviewerId_status_idx" ON "tasks"("reviewerId", "status");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_revisionOfId_fkey" FOREIGN KEY ("revisionOfId") REFERENCES "proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "project_milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_onboardings" ADD CONSTRAINT "client_onboardings_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_onboardings" ADD CONSTRAINT "client_onboardings_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_onboardings" ADD CONSTRAINT "client_onboardings_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_onboardings" ADD CONSTRAINT "client_onboardings_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_onboardingId_fkey" FOREIGN KEY ("onboardingId") REFERENCES "client_onboardings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_executions" ADD CONSTRAINT "workflow_executions_workflowRuleId_fkey" FOREIGN KEY ("workflowRuleId") REFERENCES "workflow_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_executions" ADD CONSTRAINT "workflow_executions_workflowEventId_fkey" FOREIGN KEY ("workflowEventId") REFERENCES "workflow_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seo_audit_items" ADD CONSTRAINT "seo_audit_items_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seo_audit_items" ADD CONSTRAINT "seo_audit_items_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
