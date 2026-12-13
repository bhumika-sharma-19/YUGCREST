import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { MarketingWorkspace } from "@/components/admin/marketing-workspace";
import { hasAnyPermission, hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  listCampaignCatalogs,
  listCampaigns,
} from "@/lib/marketing/campaigns";
import {
  listCreativeCatalogs,
  listCreatives,
} from "@/lib/marketing/creatives";
import { listSeoAuditItems } from "@/lib/marketing/seo";

export const metadata: Metadata = {
  title: "Marketing Operations | YUGCREST",
  robots: { index: false, follow: false },
};

async function MarketingPageContent() {
  await connection();
  const session = await requirePermission("marketing.read");

  const [initialData, catalogs, initialCreatives, creativeCatalogs, initialSeoItems] =
    await Promise.all([
      listCampaigns(),
      listCampaignCatalogs(),
      listCreatives(),
      listCreativeCatalogs(),
      listSeoAuditItems(),
    ]);

  return (
    <MarketingWorkspace
      initialData={initialData}
      catalogs={catalogs}
      initialCreatives={initialCreatives}
      creativeCatalogs={creativeCatalogs}
      initialSeoItems={initialSeoItems}
      canCreate={hasPermission(session, "marketing.create")}
      canUpdate={hasPermission(session, "marketing.update")}
      canArchive={hasPermission(session, "marketing.archive")}
      canDeleteCreative={hasAnyPermission(session, [
        "marketing.archive",
        "marketing.update",
      ])}
    />
  );
}

export default function AdminMarketingPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading marketing campaigns...
        </div>
      }
    >
      <MarketingPageContent />
    </Suspense>
  );
}
