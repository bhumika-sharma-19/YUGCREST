import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import type { ConvertLeadToClientInput } from "@/lib/clients/schema";

const MAX_CLIENT_CODE_ATTEMPTS = 3;

export const INTERACTIVE_TX_OPTIONS = {
  maxWait: 10000,
  timeout: 20000,
} as const;

export const CLIENT_SELECT = {
  id: true,
  clientCode: true,
  leadId: true,
  companyName: true,
  contactName: true,
  email: true,
  phone: true,
  industry: true,
  address: true,
  gstNumber: true,
  startDate: true,
  accountManagerId: true,
  status: true,
  notes: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  lead: {
    select: { leadCode: true },
  },
  accountManager: {
    select: { fullName: true },
  },
  _count: {
    select: {
      clientServices: true,
      projects: true,
      proposals: true,
      invoices: true,
    },
  },
} as const;

export type ClientRow = Prisma.ClientGetPayload<{ select: typeof CLIENT_SELECT }>;

export function generateClientCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-CL-${datePart}-${randomPart}`;
}

function isUniqueClientCodeConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  if (error.code !== "P2002") {
    return false;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("clientCode");
  }
  return typeof target === "string" && target.includes("clientCode");
}

export interface LeadConversionSource {
  id: string;
  leadCode: string;
  fullName: string;
  businessName: string | null;
  email: string;
  phone: string | null;
  notes: string | null;
}

export interface CreateClientFromLeadParams {
  lead: LeadConversionSource;
  input?: Partial<ConvertLeadToClientInput>;
  accountManagerId: string | null;
  accountManagerUserId: string | null;
  actor: InternalSessionContext;
  ipAddress?: string;
  skipExistingCheck?: boolean;
  skipLeadUpdate?: boolean;
}

/**
 * Atomically converts an existing Lead into an active Client inside an active
 * Prisma transaction, ensuring idempotency if the lead already has a client.
 */
export async function createClientFromLeadTx(
  tx: Prisma.TransactionClient,
  {
    lead,
    input,
    accountManagerId,
    accountManagerUserId,
    actor,
    ipAddress,
    skipExistingCheck = false,
    skipLeadUpdate = false,
  }: CreateClientFromLeadParams
): Promise<{ client: ClientRow; created: boolean }> {
  if (!skipExistingCheck) {
    const existingClient = await tx.client.findUnique({
      where: { leadId: lead.id },
      select: CLIENT_SELECT,
    });

    if (existingClient) {
      return { client: existingClient, created: false };
    }
  }

  const companyName =
    input?.companyName?.trim() || lead.businessName?.trim() || lead.fullName;
  const contactName = input?.contactName?.trim() || lead.fullName;
  const email = input?.email ?? lead.email;
  const phone = input?.phone !== undefined ? input.phone : lead.phone;
  const notes = input?.notes !== undefined ? input.notes : lead.notes;

  let createdClient: ClientRow | null = null;
  for (let attempt = 1; attempt <= MAX_CLIENT_CODE_ATTEMPTS; attempt++) {
    try {
      createdClient = await tx.client.create({
        data: {
          clientCode: generateClientCode(),
          leadId: lead.id,
          companyName,
          contactName,
          email,
          phone: phone ?? null,
          industry: input?.industry ?? null,
          address: input?.address ?? null,
          gstNumber: input?.gstNumber?.trim().toUpperCase() || null,
          accountManagerId,
          status: "ACTIVE",
          notes: notes ?? null,
        },
        select: CLIENT_SELECT,
      });
      break;
    } catch (error) {
      if (
        attempt === MAX_CLIENT_CODE_ATTEMPTS ||
        !isUniqueClientCodeConflict(error)
      ) {
        throw error;
      }
    }
  }

  if (!createdClient) {
    throw new Error("Unable to allocate a unique client code.");
  }

  if (!skipLeadUpdate) {
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        status: "WON",
        lostReason: null,
        convertedAt: new Date(),
      },
    });
  }

  await tx.leadActivity.create({
    data: {
      leadId: lead.id,
      createdByUserId: actor.user.id,
      type: "SYSTEM",
      subject: `Converted to Client ${createdClient.clientCode}`,
      description: `${createdClient.companyName} onboarded as an active client by ${actor.user.name}.`,
      completedAt: new Date(),
    },
  });

  if (accountManagerUserId && accountManagerUserId !== actor.user.id) {
    await tx.notification.create({
      data: {
        recipientUserId: accountManagerUserId,
        title: `Lead Converted: ${createdClient.companyName}`,
        message: `${lead.leadCode} converted to client ${createdClient.clientCode} and assigned to you.`,
        type: "ACTION_REQUIRED",
        entityType: "Client",
        entityId: createdClient.id,
      },
    });
  }

  await recordAuditLog(
    {
      actorUserId: actor.user.id,
      action: "lead.converted_to_client",
      entityType: "Client",
      entityId: createdClient.id,
      summary: `Converted lead ${lead.leadCode} to client ${createdClient.clientCode} (${createdClient.companyName})`,
      metadata: {
        leadId: lead.id,
        leadCode: lead.leadCode,
        clientCode: createdClient.clientCode,
        accountManagerId: createdClient.accountManagerId,
      },
      ipAddress,
    },
    tx
  );

  return { client: createdClient, created: true };
}
