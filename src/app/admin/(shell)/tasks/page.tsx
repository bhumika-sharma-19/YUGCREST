import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { TasksWorkspace } from "@/components/admin/tasks-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listTaskCatalogs, listTasks } from "@/lib/tasks/service";

export const metadata: Metadata = {
  title: "Tasks | YUGCREST",
  robots: { index: false, follow: false },
};

async function TasksPageContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  await connection();
  const session = await requirePermission("tasks.read");
  const { projectId } = await searchParams;

  const [initialData, catalogs] = await Promise.all([
    listTasks(projectId ? { projectId } : {}, session),
    listTaskCatalogs(),
  ]);

  return (
    <TasksWorkspace
      initialData={initialData}
      catalogs={catalogs}
      initialProjectId={projectId ?? ""}
      canCreate={hasPermission(session, "tasks.create")}
      canUpdate={hasPermission(session, "tasks.update")}
      canArchive={hasPermission(session, "tasks.archive")}
    />
  );
}

export default function AdminTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading task board...
        </div>
      }
    >
      <TasksPageContent searchParams={searchParams} />
    </Suspense>
  );
}
