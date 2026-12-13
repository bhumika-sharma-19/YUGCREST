import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProjectDetailWorkspace } from "@/components/admin/project-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  getProjectDetail,
  listProjectCatalogs,
} from "@/lib/projects/service";

export const metadata: Metadata = {
  title: "Project Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("projects.read");
  const { id } = await params;

  const [project, catalogs] = await Promise.all([
    getProjectDetail(id, session),
    listProjectCatalogs(),
  ]);

  if (!project) {
    notFound();
  }

  return (
    <ProjectDetailWorkspace
      initialProject={project}
      catalogs={catalogs}
      canUpdate={hasPermission(session, "projects.update")}
      canArchive={hasPermission(session, "projects.archive")}
    />
  );
}

export default function AdminProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading project workspace...
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}
