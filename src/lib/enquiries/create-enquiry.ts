import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  resolveServiceSlugFromLabel,
  type CreateEnquiryInput,
} from "@/lib/enquiries/schema";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";

const DEDUP_WINDOW_MS = 10 * 60 * 1000;
const MAX_LEAD_CODE_ATTEMPTS = 3;

function generateLeadCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-LD-${datePart}-${randomPart}`;
}

function isUniqueLeadCodeConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  if (error.code !== "P2002") {
    return false;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("leadCode");
  }
  return typeof target === "string" && target.includes("leadCode");
}

export interface CreateEnquiryResult {
  id: string;
  leadCode: string;
  deduplicated: boolean;
}

/**
 * Persists a validated public website enquiry as a CRM Lead along with its
 * initial LeadActivity, internal team Notifications, and AuditLog entry.
 * Performs read lookups and short-window deduplication before opening a write
 * transaction to minimize database connection hold times.
 */
export async function createWebsiteEnquiry(
  input: CreateEnquiryInput,
  ipAddress?: string
): Promise<CreateEnquiryResult> {
  const serviceSlug = resolveServiceSlugFromLabel(input.serviceRequired);
  const dedupCutoff = new Date(Date.now() - DEDUP_WINDOW_MS);

  const [existingDuplicate, matchedService, notifyUsers] = await Promise.all([
    db.lead.findFirst({
      where: {
        email: input.email,
        interestedServiceText: input.serviceRequired,
        status: "NEW_ENQUIRY",
        archivedAt: null,
        enquiryDate: { gte: dedupCutoff },
      },
      orderBy: { enquiryDate: "desc" },
      select: { id: true, leadCode: true },
    }),
    db.service.findFirst({
      where: {
        status: "ACTIVE",
        ...(serviceSlug
          ? {
              OR: [
                { slug: serviceSlug },
                { name: { equals: input.serviceRequired, mode: "insensitive" } },
              ],
            }
          : {
              name: { equals: input.serviceRequired, mode: "insensitive" },
            }),
      },
      select: { id: true },
    }),
    db.user.findMany({
      where: {
        isActive: true,
        role: {
          slug: { in: ["owner", "admin", "sales_executive"] },
        },
      },
      select: { id: true },
    }),
  ]);

  if (existingDuplicate) {
    return {
      ...existingDuplicate,
      deduplicated: true,
    };
  }

  const preferredContactLabel = input.preferredContactMethod ?? null;

  const result = await db.$transaction(
    async (tx) => {
      let lead: { id: string; leadCode: string } | null = null;

      for (let attempt = 1; attempt <= MAX_LEAD_CODE_ATTEMPTS; attempt++) {
        try {
          lead = await tx.lead.create({
            data: {
              leadCode: generateLeadCode(),
              fullName: input.fullName,
              businessName: input.company,
              email: input.email,
              phone: input.phone,
              interestedServiceText: input.serviceRequired,
              interestedServiceId: matchedService?.id,
              budgetLabel: input.estimatedBudget,
              projectDescription: input.projectDescription,
              preferredContactMethod: preferredContactLabel,
              source: "Website",
              status: "NEW_ENQUIRY",
            },
            select: {
              id: true,
              leadCode: true,
            },
          });
          break;
        } catch (error) {
          if (
            attempt === MAX_LEAD_CODE_ATTEMPTS ||
            !isUniqueLeadCodeConflict(error)
          ) {
            throw error;
          }
        }
      }

      if (!lead) {
        throw new Error("Unable to allocate a unique lead reference code.");
      }

      const activityDescriptionParts = [
        `Service: ${input.serviceRequired}`,
        `Estimated Budget: ${input.estimatedBudget}`,
      ];
      if (preferredContactLabel) {
        activityDescriptionParts.push(
          `Preferred Contact: ${preferredContactLabel}`
        );
      }

      await Promise.all([
        tx.leadActivity.create({
          data: {
            leadId: lead.id,
            type: "SYSTEM",
            subject: "Website consultation enquiry received",
            description: activityDescriptionParts.join(" | "),
            completedAt: new Date(),
          },
        }),
        notifyUsers.length > 0
          ? tx.notification.createMany({
              data: notifyUsers.map((user) => ({
                recipientUserId: user.id,
                title: `New Enquiry: ${input.fullName}`,
                message: `${input.company ? `${input.company} — ` : ""}${input.serviceRequired} (${input.estimatedBudget})`,
                type: "ACTION_REQUIRED",
                entityType: "Lead",
                entityId: lead.id,
                actionUrl: `/admin/leads/${lead.id}`,
              })),
            })
          : Promise.resolve(),
        tx.auditLog.create({
          data: {
            action: "CREATE",
            entityType: "Lead",
            entityId: lead.id,
            summary: `Public website enquiry created lead ${lead.leadCode}`,
            metadata: {
              source: "Website",
              serviceRequired: input.serviceRequired,
              estimatedBudget: input.estimatedBudget,
              ...(preferredContactLabel
                ? { preferredContactMethod: preferredContactLabel }
                : {}),
            },
            ipAddress: ipAddress ?? null,
          },
        }),
      ]);

      return {
        ...lead,
        deduplicated: false,
      };
    },
    { maxWait: 10000, timeout: 15000 }
  );

  if (!result.deduplicated) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "enquiry.received",
        idempotencyKey: `enquiry.received:${result.id}`,
        entityType: "Lead",
        entityId: result.id,
        payload: {
          source: "Website",
          serviceRequired: input.serviceRequired,
          estimatedBudget: input.estimatedBudget,
        },
        ipAddress,
      });
    } catch (error) {
      console.error("Failed to dispatch enquiry.received workflow:", error);
    }
  }

  return result;
}
