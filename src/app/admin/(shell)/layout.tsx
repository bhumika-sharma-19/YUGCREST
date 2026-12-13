import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { getVisibleAdminNav } from "@/lib/admin-navigation";
import { requireAdminSession } from "@/lib/auth/rbac";
import { db } from "@/lib/db";

async function AdminShellLoader({ children }: { children: ReactNode }) {
  await connection();
  const session = await requireAdminSession();

  const unreadNotifications = await db.notification.count({
    where: {
      recipientUserId: session.user.id,
      isRead: false,
    },
  });

  const navItems = getVisibleAdminNav(session);

  return (
    <AdminShell
      userName={session.user.name}
      userEmail={session.user.email}
      roleName={session.user.role.name}
      unreadNotifications={unreadNotifications}
      navItems={navItems}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="public-editorial flex min-h-screen items-center justify-center bg-[#F9FAFB] text-sm text-[#6B7280]">
          Loading YUGCREST Admin...
        </div>
      }
    >
      <AdminShellLoader>{children}</AdminShellLoader>
    </Suspense>
  );
}
