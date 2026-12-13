import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ProjectsWorkspace } from "@/components/admin/projects-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  listProjectCatalogs,
  listProjects,
} from "@/lib/projects/service";

export const metadata: Metadata = {
  title: "Projects | YUGCREST",
  robots: { index: false, follow: false },
};

async function ProjectsPageContent() {
  await connection();
  const session = await requirePermission("projects.read");

  const [initialData, catalogs] = await Promise.all([
    listProjects({}, session),
    listProjectCatalogs(),
  ]);

  return (
    <ProjectsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "projects.create")}
      canUpdate={hasPermission(session, "projects.update")}
      canArchive={hasPermission(session, "projects.archive")}
    />
  );
}

export default function AdminProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading delivery projects...
        </div>
      }
    >
      <ProjectsPageContent />
    </Suspense>
  );
}
