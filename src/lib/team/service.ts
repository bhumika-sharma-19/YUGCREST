import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type {
  CreateTeamMemberInput,
  TeamQueryInput,
  UpdateTeamMemberInput,
} from "@/lib/team/schema";

export interface TeamMemberRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  designation: string;
  joiningDate: string;
  employmentStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "TERMINATED";
  notes: string | null;
  archivedAt: string | null;
  department: {
    id: string;
    name: string;
    slug: string;
  };
  user: {
    id: string;
    isActive: boolean;
    hasLoginLinked: boolean;
    role: {
      id: string;
      name: string;
      slug: string;
    };
  } | null;
}

export class TeamServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function generateEmployeeCode(): string {
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  const stamp = Date.now().toString().slice(-4);
  return `YC-EMP-${stamp}${suffix}`;
}

function serializeMember(row: {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  designation: string;
  joiningDate: Date;
  employmentStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "TERMINATED";
  notes: string | null;
  archivedAt: Date | null;
  department: { id: string; name: string; slug: string };
  user: {
    id: string;
    isActive: boolean;
    authUserId: string | null;
    role: { id: string; name: string; slug: string };
  } | null;
}): TeamMemberRecord {
  return {
    id: row.id,
    employeeCode: row.employeeCode,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    designation: row.designation,
    joiningDate: row.joiningDate.toISOString(),
    employmentStatus: row.employmentStatus,
    notes: row.notes,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    department: row.department,
    user: row.user
      ? {
          id: row.user.id,
          isActive: row.user.isActive,
          hasLoginLinked: Boolean(row.user.authUserId),
          role: row.user.role,
        }
      : null,
  };
}

export async function listRolesAndDepartments() {
  const [roles, departments] = await Promise.all([
    db.role.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, description: true },
    }),
    db.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
  ]);

  return { roles, departments };
}

export async function listTeamMembers(query: Partial<TeamQueryInput> = {}) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const skip = (page - 1) * pageSize;

  const where: Prisma.EmployeeWhereInput = {};

  if (!query.includeArchived) {
    where.archivedAt = null;
  }
  if (query.departmentId) {
    where.departmentId = query.departmentId;
  }
  if (query.status) {
    where.employmentStatus = query.status;
  }
  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
      { employeeCode: { contains: query.search, mode: "insensitive" } },
      { designation: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await Promise.all([
    db.employee.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        joiningDate: true,
        employmentStatus: true,
        notes: true,
        archivedAt: true,
        department: {
          select: { id: true, name: true, slug: true },
        },
        user: {
          select: {
            id: true,
            isActive: true,
            authUserId: true,
            role: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    }),
    db.employee.count({ where }),
  ]);

  return {
    items: rows.map(serializeMember),
    total,
    page,
    pageSize,
  };
}

async function provisionOptionalNeonAuthUser(params: {
  name: string;
  email: string;
  password: string;
  origin: string;
}): Promise<string | null> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    throw new TeamServiceError(
      "Login credential provisioning is unavailable because NEON_AUTH_BASE_URL is not configured.",
      503
    );
  }

  const response = await fetch(`${baseUrl}/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: params.origin,
    },
    body: JSON.stringify({
      name: params.name,
      email: params.email,
      password: params.password,
    }),
  });

  if (!response.ok) {
    console.error(
      "Neon Auth credential provisioning failed:",
      response.status,
      await response.text().catch(() => "")
    );
    throw new TeamServiceError(
      `Could not provision login credentials (status ${response.status}).`,
      400
    );
  }

  const payload = (await response.json()) as { user?: { id?: string } };
  return payload.user?.id ?? null;
}

export async function createTeamMember(
  input: CreateTeamMemberInput,
  actor: InternalSessionContext,
  options?: { origin?: string; ipAddress?: string }
): Promise<TeamMemberRecord> {
  const [role, department, existingEmail] = await Promise.all([
    db.role.findUnique({
      where: { id: input.roleId },
      select: { id: true, name: true, slug: true },
    }),
    db.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true, name: true, isActive: true },
    }),
    db.employee.findUnique({
      where: { email: input.email },
      select: { id: true },
    }),
  ]);

  if (!role) {
    throw new TeamServiceError("Selected role does not exist.", 400);
  }
  if (role.slug === "owner" && actor.user.role.slug !== "owner") {
    throw new TeamServiceError(
      "Only an Owner can assign the Owner role.",
      403
    );
  }
  if (!department || !department.isActive) {
    throw new TeamServiceError("Selected department is invalid.", 400);
  }
  if (existingEmail) {
    throw new TeamServiceError(
      "An employee with this email address already exists.",
      409
    );
  }

  const existingUser = await db.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existingUser) {
    throw new TeamServiceError(
      "A user account with this email address already exists.",
      409
    );
  }

  let authUserId: string | null = null;
  if (input.initialPassword) {
    authUserId = await provisionOptionalNeonAuthUser({
      name: input.fullName,
      email: input.email,
      password: input.initialPassword,
      origin: options?.origin ?? "http://localhost:3000",
    });
  }

  const employeeCode = generateEmployeeCode();
  const joiningDate = new Date(input.joiningDate);
  const isActiveUser = input.employmentStatus !== "TERMINATED";

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.fullName,
        email: input.email,
        authUserId,
        roleId: role.id,
        isActive: isActiveUser,
      },
    });

    const employee = await tx.employee.create({
      data: {
        employeeCode,
        userId: user.id,
        departmentId: department.id,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        designation: input.designation,
        joiningDate,
        employmentStatus: input.employmentStatus,
        notes: input.notes,
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        joiningDate: true,
        employmentStatus: true,
        notes: true,
        archivedAt: true,
        department: {
          select: { id: true, name: true, slug: true },
        },
        user: {
          select: {
            id: true,
            isActive: true,
            authUserId: true,
            role: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "CREATE",
        entityType: "Employee",
        entityId: employee.id,
        summary: `Created team member ${employee.fullName} (${role.name})`,
        metadata: {
          employeeCode: employee.employeeCode,
          department: department.name,
          role: role.slug,
        },
        ipAddress: options?.ipAddress,
      },
      tx
    );

    return employee;
  });

  return serializeMember(created);
}

export async function updateTeamMember(
  employeeId: string,
  input: UpdateTeamMemberInput,
  actor: InternalSessionContext,
  options?: { ipAddress?: string }
): Promise<TeamMemberRecord> {
  const existing = await db.employee.findUnique({
    where: { id: employeeId },
    include: {
      user: {
        include: {
          role: { select: { id: true, slug: true, name: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new TeamServiceError("Team member not found.", 404);
  }

  const isDeactivatingSelf =
    existing.userId === actor.user.id &&
    (input.action === "archive" ||
      input.employmentStatus === "INACTIVE" ||
      input.employmentStatus === "TERMINATED");
  if (isDeactivatingSelf) {
    throw new TeamServiceError(
      "You cannot archive or deactivate your own active user account.",
      400
    );
  }

  if (
    existing.user?.role.slug === "owner" &&
    actor.user.role.slug !== "owner"
  ) {
    throw new TeamServiceError(
      "Only an Owner can modify an Owner account.",
      403
    );
  }

  let targetRoleSlug: string | null = null;
  if (input.roleId) {
    const targetRole = await db.role.findUnique({
      where: { id: input.roleId },
      select: {
        id: true,
        slug: true,
        permissions: { select: { permission: { select: { key: true } } } },
      },
    });
    if (!targetRole) {
      throw new TeamServiceError("Selected role does not exist.", 400);
    }
    targetRoleSlug = targetRole.slug;
    if (actor.user.role.slug !== "owner") {
      if (existing.userId === actor.user.id && input.roleId !== existing.user?.roleId) {
        throw new TeamServiceError(
          "You cannot change your own role.",
          403
        );
      }
      if (targetRole.slug === "owner") {
        throw new TeamServiceError(
          "Only an Owner can assign the Owner role.",
          403
        );
      }
      const missingPerm = targetRole.permissions.find(
        (entry) => !actor.permissions.has(entry.permission.key)
      );
      if (missingPerm) {
        throw new TeamServiceError(
          "You cannot assign a role with permissions you do not hold.",
          403
        );
      }
    }
  }

  if (input.departmentId) {
    const dept = await db.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true, isActive: true },
    });
    if (!dept || !dept.isActive) {
      throw new TeamServiceError("Selected department is invalid.", 400);
    }
  }

  const updated = await db.$transaction(async (tx) => {
    const now = new Date();
    const isArchive = input.action === "archive";
    const isRestore = input.action === "restore";

    const willDeactivate =
      isArchive ||
      input.employmentStatus === "INACTIVE" ||
      input.employmentStatus === "TERMINATED";
    const willDemoteOwner =
      targetRoleSlug !== null && targetRoleSlug !== "owner";

    if (
      existing.user?.role.slug === "owner" &&
      (willDeactivate || willDemoteOwner)
    ) {
      const otherActiveOwners = await tx.user.count({
        where: {
          id: { not: existing.user.id },
          isActive: true,
          archivedAt: null,
          role: { slug: "owner" },
        },
      });
      if (otherActiveOwners === 0) {
        throw new TeamServiceError(
          "Cannot deactivate or demote the last active Owner account.",
          400
        );
      }
    }

    if (existing.userId) {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          name: input.fullName ?? undefined,
          roleId: input.roleId ?? undefined,
          isActive: isArchive
            ? false
            : isRestore
              ? true
              : input.employmentStatus
                ? input.employmentStatus !== "INACTIVE" &&
                  input.employmentStatus !== "TERMINATED"
                : undefined,
          archivedAt: isArchive ? now : isRestore ? null : undefined,
        },
      });
    }

    const employee = await tx.employee.update({
      where: { id: employeeId },
      data: {
        fullName: input.fullName ?? undefined,
        phone: input.phone !== undefined ? input.phone : undefined,
        departmentId: input.departmentId ?? undefined,
        designation: input.designation ?? undefined,
        joiningDate: input.joiningDate
          ? new Date(input.joiningDate)
          : undefined,
        employmentStatus: isArchive
          ? "INACTIVE"
          : isRestore
            ? "ACTIVE"
            : (input.employmentStatus ?? undefined),
        notes: input.notes !== undefined ? input.notes : undefined,
        archivedAt: isArchive ? now : isRestore ? null : undefined,
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        joiningDate: true,
        employmentStatus: true,
        notes: true,
        archivedAt: true,
        department: {
          select: { id: true, name: true, slug: true },
        },
        user: {
          select: {
            id: true,
            isActive: true,
            authUserId: true,
            role: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: isArchive ? "ARCHIVE" : isRestore ? "RESTORE" : "UPDATE",
        entityType: "Employee",
        entityId: employee.id,
        summary: `${isArchive ? "Archived" : isRestore ? "Restored" : "Updated"} team member ${employee.fullName}`,
        metadata: {
          action: input.action,
          roleId: input.roleId ?? null,
          departmentId: input.departmentId ?? null,
          employmentStatus: employee.employmentStatus,
        },
        ipAddress: options?.ipAddress,
      },
      tx
    );

    return employee;
  });

  return serializeMember(updated);
}
