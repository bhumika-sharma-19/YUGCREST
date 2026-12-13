import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DocumentsWorkspace } from "@/components/admin/documents-workspace";
import { hasAnyPermission, requireAdminSession } from "@/lib/auth/rbac";
import {
  listDocumentCatalogs,
  listDocuments,
} from "@/lib/documents/service";

export const metadata: Metadata = {
  title: "Document Vault | YUGCREST",
  robots: { index: false, follow: false },
};

async function DocumentsPageContent() {
  await connection();
  const session = await requireAdminSession();

  if (
    !hasAnyPermission(session, [
      "clients.read",
      "projects.read",
      "contracts.read",
      "tasks.read",
      "finance.read",
      "marketing.read",
      "settings.read",
    ])
  ) {
    redirect("/admin/forbidden");
  }

  const [initialData, catalogs] = await Promise.all([
    listDocuments(),
    listDocumentCatalogs(),
  ]);

  const canCreate = hasAnyPermission(session, [
    "clients.create",
    "projects.create",
    "contracts.create",
    "tasks.create",
    "finance.create",
    "marketing.create",
    "settings.manage",
  ]);

  const canManageAll =
    session.user.role.slug === "owner" ||
    hasAnyPermission(session, [
      "settings.manage",
      "clients.manage",
      "projects.manage",
    ]);

  return (
    <DocumentsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={canCreate}
      canManageAll={canManageAll}
      currentUserId={session.user.id}
    />
  );
}

export default function AdminDocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading document vault...
        </div>
      }
    >
      <DocumentsPageContent />
    </Suspense>
  );
}
