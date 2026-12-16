"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Info,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { CreativesPipeline } from "@/components/admin/creatives-pipeline";

const CampaignFormModal = dynamic(() =>
  import("@/components/admin/campaign-form-modal").then(
    (m) => m.CampaignFormModal
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import type {
  CampaignCatalogData,
  CampaignsKpis,
  CampaignSummaryRecord,
  ListCampaignsResult,
} from "@/lib/marketing/campaigns";
import type {
  CreativeCatalogData,
  ListCreativesResult,
} from "@/lib/marketing/creatives";
import type { SeoAuditItemRecord } from "@/lib/marketing/seo";
import {
  CAMPAIGN_PLATFORM_META,
  CAMPAIGN_PLATFORM_VALUES,
  CAMPAIGN_STATUS_META,
  CAMPAIGN_STATUS_VALUES,
  SEO_ITEM_TYPES,
  type CampaignStatusValue,
  type SeoItemTypeValue,
} from "@/lib/marketing/schema";

interface MarketingWorkspaceProps {
  initialData: ListCampaignsResult;
  catalogs: CampaignCatalogData;
  initialCreatives: ListCreativesResult;
  creativeCatalogs: CreativeCatalogData;
  initialSeoItems: SeoAuditItemRecord[];
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
  canDeleteCreative: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function MarketingWorkspace({
  initialData,
  catalogs,
  initialCreatives,
  creativeCatalogs,
  initialSeoItems,
  canCreate,
  canUpdate,
  canArchive,
  canDeleteCreative,
}: MarketingWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"campaigns" | "creatives" | "seo">(
    "campaigns"
  );
  const [seoItems, setSeoItems] = useState<SeoAuditItemRecord[]>(initialSeoItems);
  const [seoClientId, setSeoClientId] = useState(catalogs.clients[0]?.id ?? "");
  const [seoType, setSeoType] = useState<SeoItemTypeValue>("KEYWORD");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoKeyword, setSeoKeyword] = useState("");
  const [seoUrl, setSeoUrl] = useState("");
  const [seoCurrentRank, setSeoCurrentRank] = useState("");
  const [seoTargetRank, setSeoTargetRank] = useState("");
  const [seoAuditScore, setSeoAuditScore] = useState("");
  const [seoBusy, setSeoBusy] = useState(false);
  const [campaigns, setCampaigns] = useState<CampaignSummaryRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);
  const [kpis, setKpis] = useState<CampaignsKpis>(initialData.kpis);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] =
    useState<CampaignSummaryRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchCampaigns(overrides?: {
    search?: string;
    status?: string;
    platform?: string;
    clientId?: string;
    includeArchived?: boolean;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qStatus = overrides?.status ?? statusFilter;
    const qPlatform = overrides?.platform ?? platformFilter;
    const qClient = overrides?.clientId ?? clientFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qPlatform) params.set("platform", qPlatform);
    if (qClient) params.set("clientId", qClient);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(
        `/api/admin/marketing/campaigns?${params.toString()}`
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListCampaignsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load campaigns.",
        });
        return;
      }

      setCampaigns(payload.items);
      if (payload.statusCounts) setStatusCounts(payload.statusCounts);
      if (payload.kpis) setKpis(payload.kpis);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading campaigns.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchCampaigns();
  }

  async function handleArchiveAction(
    campaign: CampaignSummaryRecord,
    action: "archive" | "restore"
  ) {
    setBusyId(campaign.id);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/marketing/campaigns/${campaign.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update campaign.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text:
          action === "archive"
            ? `Archived campaign ${campaign.campaignCode}.`
            : `Restored campaign ${campaign.campaignCode}.`,
      });
      await fetchCampaigns();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating campaign.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSeoItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!seoClientId || !seoTitle.trim()) return;
    setSeoBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/marketing/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: seoClientId,
          itemType: seoType,
          title: seoTitle.trim(),
          keyword: seoKeyword.trim() || undefined,
          targetUrl: seoUrl.trim() || undefined,
          currentRank: seoCurrentRank ? Number(seoCurrentRank) : undefined,
          targetRank: seoTargetRank ? Number(seoTargetRank) : undefined,
          auditScore: seoAuditScore ? Number(seoAuditScore) : undefined,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        item?: SeoAuditItemRecord;
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.item) {
        setFeedback({ type: "error", text: payload.error ?? "Failed to save SEO item." });
        return;
      }
      setSeoItems((prev) => [payload.item!, ...prev]);
      setSeoTitle("");
      setSeoKeyword("");
      setSeoUrl("");
      setSeoCurrentRank("");
      setSeoTargetRank("");
      setSeoAuditScore("");
      setFeedback({ type: "success", text: `Added SEO ${payload.item.itemType.toLowerCase()} item.` });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while saving SEO item." });
    } finally {
      setSeoBusy(false);
    }
  }

  async function handleToggleSeoStatus(item: SeoAuditItemRecord, nextStatus: string) {
    setSeoBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/marketing/seo", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        item?: SeoAuditItemRecord;
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.item) {
        setFeedback({ type: "error", text: payload.error ?? "Failed to update SEO item." });
        return;
      }
      setSeoItems((prev) =>
        prev.map((row) => (row.id === payload.item!.id ? payload.item! : row))
      );
      router.refresh();
    } finally {
      setSeoBusy(false);
    }
  }

  const totalCount = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Marketing Operations &amp; Campaigns
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Plan multi-channel client campaigns across Meta, Google, LinkedIn,
            SEO, and Content pipelines.
          </p>
        </div>

        {canCreate && activeTab === "campaigns" ? (
          <Button
            onClick={() => {
              setEditingCampaign(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New Campaign
          </Button>
        ) : null}
      </div>

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("campaigns")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "campaigns"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          Campaigns &amp; Ad Spend ({kpis.totalCampaigns})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("creatives")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "creatives"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          Creative Pipeline &amp; Calendar ({initialCreatives.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("seo")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "seo"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          SEO Operations &amp; Audits ({seoItems.length})
        </button>
      </div>

      {activeTab === "creatives" ? (
        <CreativesPipeline
          initialData={initialCreatives}
          catalogs={creativeCatalogs}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDeleteCreative}
        />
      ) : activeTab === "seo" ? (
        <div className="space-y-6">
          {feedback ? (
            <div
              className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          ) : null}

          {canCreate ? (
            <form
              onSubmit={handleCreateSeoItem}
              className="grid gap-3 rounded-2xl border border-border bg-card p-5 md:grid-cols-4"
            >
              <div className="md:col-span-4">
                <h2 className="text-sm font-semibold text-foreground">
                  Add SEO Keyword, Website Audit, or Optimization Task
                </h2>
              </div>
              <select
                value={seoClientId}
                onChange={(e) => setSeoClientId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                <option value="">Select client...</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
              <select
                value={seoType}
                onChange={(e) => setSeoType(e.target.value as SeoItemTypeValue)}
                className={INPUT_CLASS}
              >
                {SEO_ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Audit item / SEO objective title *"
                className={`${INPUT_CLASS} md:col-span-2`}
              />
              <input
                type="text"
                value={seoKeyword}
                onChange={(e) => setSeoKeyword(e.target.value)}
                placeholder="Target keyword (optional)"
                className={INPUT_CLASS}
              />
              <input
                type="url"
                value={seoUrl}
                onChange={(e) => setSeoUrl(e.target.value)}
                placeholder="Target URL (https://...)"
                className={INPUT_CLASS}
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min="1"
                  value={seoCurrentRank}
                  onChange={(e) => setSeoCurrentRank(e.target.value)}
                  placeholder="Rank"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  min="1"
                  value={seoTargetRank}
                  onChange={(e) => setSeoTargetRank(e.target.value)}
                  placeholder="Goal"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={seoAuditScore}
                  onChange={(e) => setSeoAuditScore(e.target.value)}
                  placeholder="Score%"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={seoBusy}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  {seoBusy ? "Saving..." : "Add SEO Item"}
                </Button>
              </div>
            </form>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-semibold tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-3">Client &amp; Type</th>
                    <th className="px-4 py-3">Title &amp; URL</th>
                    <th className="px-4 py-3">Keyword</th>
                    <th className="px-4 py-3 text-right">Rank / Target</th>
                    <th className="px-4 py-3 text-right">Audit Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {seoItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-muted-foreground">
                        No SEO keywords, website audits, or content optimization items recorded yet.
                      </td>
                    </tr>
                  ) : (
                    seoItems.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{item.clientName}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.itemType.replaceAll("_", " ")}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{item.title}</p>
                          {item.targetUrl ? (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {item.targetUrl}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-foreground">{item.keyword ?? "—"}</td>
                        <td className="px-4 py-3 text-right font-medium text-foreground">
                          {item.currentRank !== null ? `#${item.currentRank}` : "—"} /{" "}
                          {item.targetRank !== null ? `#${item.targetRank}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-foreground">
                          {item.auditScore !== null ? `${item.auditScore}/100` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {canUpdate ? (
                            <select
                              value={item.status}
                              disabled={seoBusy}
                              onChange={(e) => void handleToggleSeoStatus(item, e.target.value)}
                              className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                            >
                              <option value="OPEN">OPEN</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="OPTIMIZED">OPTIMIZED</option>
                              <option value="VERIFIED">VERIFIED</option>
                            </select>
                          ) : (
                            <span>{item.status}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {formatShortDate(item.lastCheckedAt ?? item.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Ad Spend Isolation Callout */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-xs text-sky-900 dark:text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <span>
          <strong>Client Media Budget Separation:</strong> Planned and reported
          ad spend figures below reflect client media budgets only and are
          never counted toward YUGCREST agency fee revenue.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Total Campaigns
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {kpis.totalCampaigns}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Active Campaigns
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {kpis.activeCampaigns}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Planned Client Ad Budget
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {formatINR(kpis.totalPlannedAdBudget)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Reported Client Ad Spend
          </p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            {formatINR(kpis.totalReportedAdSpend)}
          </p>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchCampaigns({ status: "" });
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            statusFilter === ""
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          All ({totalCount})
        </button>
        {CAMPAIGN_STATUS_VALUES.map((st: CampaignStatusValue) => {
          const meta = CAMPAIGN_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                void fetchCampaigns({ status: st });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
              <span>
                {meta.label} ({statusCounts[st] ?? 0})
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, campaign name, objective..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={platformFilter}
          onChange={(e) => {
            const val = e.target.value;
            setPlatformFilter(val);
            void fetchCampaigns({ platform: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Platforms</option>
          {CAMPAIGN_PLATFORM_VALUES.map((p) => (
            <option key={p} value={p}>
              {CAMPAIGN_PLATFORM_META[p].label}
            </option>
          ))}
        </select>

        <select
          value={clientFilter}
          onChange={(e) => {
            const val = e.target.value;
            setClientFilter(val);
            void fetchCampaigns({ clientId: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Clients</option>
          {catalogs.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName}
            </option>
          ))}
        </select>

        <label className="inline-flex cursor-pointer items-center gap-2 px-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeArchived(checked);
              void fetchCampaigns({ includeArchived: checked });
            }}
            className="rounded border-input"
          />
          <span>Show archived</span>
        </label>

        <Button type="submit" variant="secondary" disabled={loading}>
          {loading ? "Filtering..." : "Search"}
        </Button>
      </form>

      {feedback ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Campaigns Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Client / Service</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3 text-right">Client Ad Budget</th>
                <th className="px-4 py-3 text-right">Reported Spend</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {campaigns.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No campaigns match the current filter.
                  </td>
                </tr>
              ) : (
                campaigns.map((cmp) => {
                  const statusMeta = CAMPAIGN_STATUS_META[cmp.status];
                  const platformMeta = CAMPAIGN_PLATFORM_META[cmp.platform];
                  return (
                    <tr
                      key={cmp.id}
                      className={`hover:bg-muted/30 ${cmp.archivedAt ? "opacity-60" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/marketing/${cmp.id}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {cmp.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {cmp.campaignCode}
                          {cmp.objective ? ` · ${cmp.objective}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/clients/${cmp.clientId}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {cmp.clientName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {cmp.clientServiceLabel ?? cmp.clientCode}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${platformMeta.badgeClass}`}
                        >
                          {platformMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-foreground">
                        {cmp.plannedAdBudget !== null
                          ? formatINR(cmp.plannedAdBudget)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {formatINR(cmp.reportedAdSpend)}
                        </p>
                        <p className="text-muted-foreground">
                          {cmp.reportedLeadsCount} leads · {cmp.metricsCount}{" "}
                          logs
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {cmp.startDate || cmp.endDate ? (
                          <span>
                            {formatShortDate(cmp.startDate)} →{" "}
                            {formatShortDate(cmp.endDate)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                          />
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/marketing/${cmp.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            Metrics →
                          </Link>
                          {cmp.landingPageUrl ? (
                            <a
                              href={cmp.landingPageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center rounded-lg border border-border bg-background p-1.5 text-muted-foreground hover:text-foreground"
                              title="Open landing page"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                          {canUpdate && !cmp.archivedAt ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingCampaign(cmp);
                                setModalOpen(true);
                              }}
                              title="Edit campaign"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          {canArchive ? (
                            cmp.archivedAt ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === cmp.id}
                                onClick={() =>
                                  void handleArchiveAction(cmp, "restore")
                                }
                                title="Restore campaign"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === cmp.id}
                                onClick={() =>
                                  void handleArchiveAction(cmp, "archive")
                                }
                                title="Archive campaign"
                              >
                                <Archive className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                            )
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {modalOpen ? (
        <CampaignFormModal
          key={editingCampaign?.id ?? "new"}
          catalogs={catalogs}
          editingCampaign={editingCampaign}
          onClose={() => {
            setModalOpen(false);
            setEditingCampaign(null);
          }}
          onSaved={(msg) => {
            setModalOpen(false);
            setEditingCampaign(null);
            setFeedback({ type: "success", text: msg });
            void fetchCampaigns();
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
