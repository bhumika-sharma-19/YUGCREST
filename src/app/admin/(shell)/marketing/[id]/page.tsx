import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CampaignDetailWorkspace } from "@/components/admin/campaign-detail-workspace";
import { hasAnyPermission, hasPermission, requirePermission } from "@/lib/auth/rbac";
import { getCampaignDetail } from "@/lib/marketing/campaigns";
import {
  listCreativeCatalogs,
  listCreatives,
} from "@/lib/marketing/creatives";

export const metadata: Metadata = {
  title: "Campaign Performance | YUGCREST",
  robots: { index: false, follow: false },
};

async function CampaignDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("marketing.read");
  const { id } = await params;

  const [campaign, initialCreatives, creativeCatalogs] = await Promise.all([
    getCampaignDetail(id),
    listCreatives({ campaignId: id }),
    listCreativeCatalogs(),
  ]);
  if (!campaign) {
    notFound();
  }

  return (
    <CampaignDetailWorkspace
      initialCampaign={campaign}
      initialCreatives={initialCreatives}
      creativeCatalogs={creativeCatalogs}
      canCreateMetric={hasPermission(session, "marketing.create")}
      canUpdateMetric={hasPermission(session, "marketing.update")}
      canDeleteMetric={hasAnyPermission(session, [
        "marketing.archive",
        "marketing.update",
      ])}
    />
  );
}

export default function AdminCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading campaign metrics...
        </div>
      }
    >
      <CampaignDetailContent params={params} />
    </Suspense>
  );
}
