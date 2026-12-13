import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { TeamManager } from "@/components/admin/team-manager";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  listRolesAndDepartments,
  listTeamMembers,
} from "@/lib/team/service";

export const metadata: Metadata = {
  title: "Team & Roles",
  robots: { index: false, follow: false },
};

import { listTeamWorkload } from "@/lib/time-entries/service";

async function TeamPageContent() {
  await connection();
  const session = await requirePermission("team.read");

  const [teamData, catalogs, workload] = await Promise.all([
    listTeamMembers(),
    listRolesAndDepartments(),
    listTeamWorkload(30),
  ]);

  return (
    <TeamManager
      initialMembers={teamData.items}
      initialTotal={teamData.total}
      roles={catalogs.roles}
      departments={catalogs.departments}
      workload={workload}
      canCreate={hasPermission(session, "team.create")}
      canUpdate={hasPermission(session, "team.update")}
      canArchive={hasPermission(session, "team.archive")}
      isOwner={session.user.role.slug === "owner"}
      currentUserId={session.user.id}
    />
  );
}

export default function AdminTeamPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading team directory...
        </div>
      }
    >
      <TeamPageContent />
    </Suspense>
  );
}
