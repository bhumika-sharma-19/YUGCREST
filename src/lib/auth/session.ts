import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db";

export interface InternalSessionUser {
  id: string;
  authUserId: string | null;
  email: string;
  name: string;
  roleId: string;
  role: {
    id: string;
    name: string;
    slug: string;
  };
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    departmentId: string;
  } | null;
}

export interface InternalSessionContext {
  authUserId: string;
  user: InternalSessionUser;
  permissions: Set<string>;
}

export type InternalAuthState =
  | { status: "unauthenticated" }
  | { status: "forbidden"; authEmail: string }
  | { status: "authenticated"; context: InternalSessionContext };

/**
 * Resolves the current Neon Auth session and synchronizes it with an active
 * internal `public.users` record, its assigned Role, and its RBAC Permissions.
 */
export async function getInternalAuthState(): Promise<InternalAuthState> {
  const { data: session } = await auth.getSession();
  const authUser = session?.user;

  if (!authUser?.id || !authUser.email) {
    return { status: "unauthenticated" };
  }

  const normalizedEmail = authUser.email.toLowerCase();

  const userRecord = await db.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: normalizedEmail }],
    },
    include: {
      role: {
        select: {
          id: true,
          name: true,
          slug: true,
          permissions: {
            select: {
              permission: {
                select: { key: true },
              },
            },
          },
        },
      },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          departmentId: true,
        },
      },
    },
  });

  if (!userRecord || !userRecord.isActive || userRecord.archivedAt !== null) {
    return { status: "forbidden", authEmail: normalizedEmail };
  }

  // Bind authUserId on first successful login for pre-provisioned staff emails.
  if (userRecord.authUserId !== authUser.id) {
    await db.user.update({
      where: { id: userRecord.id },
      data: { authUserId: authUser.id },
    });
  }

  const permissions = new Set(
    userRecord.role.permissions.map((entry) => entry.permission.key)
  );

  return {
    status: "authenticated",
    context: {
      authUserId: authUser.id,
      user: {
        id: userRecord.id,
        authUserId: authUser.id,
        email: userRecord.email,
        name: userRecord.name,
        roleId: userRecord.roleId,
        role: {
          id: userRecord.role.id,
          name: userRecord.role.name,
          slug: userRecord.role.slug,
        },
        employee: userRecord.employee,
      },
      permissions,
    },
  };
}

export async function getCurrentInternalSession(): Promise<InternalSessionContext | null> {
  const state = await getInternalAuthState();
  return state.status === "authenticated" ? state.context : null;
}
