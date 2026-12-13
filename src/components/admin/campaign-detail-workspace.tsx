"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Info,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { CreativesPipeline } from "@/components/admin/creatives-pipeline";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import type {
  CampaignDetailRecord,
  CampaignMetricRecord,
} from "@/lib/marketing/campaigns";
import type {
  CreativeCatalogData,
  ListCreativesResult,
} from "@/lib/marketing/creatives";
import {
  CAMPAIGN_PLATFORM_META,
  CAMPAIGN_PLATFORM_VALUES,
  CAMPAIGN_STATUS_META,
  type CampaignPlatformValue,
} from "@/lib/marketing/schema";

interface CampaignDetailWorkspaceProps {
  initialCampaign: CampaignDetailRecord;
  initialCreatives: ListCreativesResult;
  creativeCatalogs: CreativeCatalogData;
  canCreateMetric: boolean;
  canUpdateMetric: boolean;
  canDeleteMetric: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function MetricFormModal({
  campaignId,
  defaultSource,
  editingMetric,
  onClose,
  onSaved,
}: {
  campaignId: string;
  defaultSource: CampaignPlatformValue;
  editingMetric: CampaignMetricRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [reportingDate, setReportingDate] = useState(() =>
    editingMetric
      ? editingMetric.reportingDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [source, setSource] = useState<CampaignPlatformValue>(
    editingMetric?.source ?? defaultSource
  );
  const [dataSource, setDataSource] = useState<"MANUAL" | "PLATFORM_INTEGRATION">(
    editingMetric?.dataSource ?? "MANUAL"
  );
  const [adSpend, setAdSpend] = useState(
    editingMetric ? String(editingMetric.adSpend) : "0"
  );
  const [impressions, setImpressions] = useState(
    editingMetric ? String(editingMetric.impressions) : "0"
  );
  const [reach, setReach] = useState(
    editingMetric ? String(editingMetric.reach) : "0"
  );
  const [clicks, setClicks] = useState(
    editingMetric ? String(editingMetric.clicks) : "0"
  );
  const [leadsCount, setLeadsCount] = useState(
    editingMetric ? String(editingMetric.leadsCount) : "0"
  );
  const [conversions, setConversions] = useState(
    editingMetric ? String(editingMetric.conversions) : "0"
  );
  const [revenueAttributed, setRevenueAttributed] = useState(
    editingMetric?.revenueAttributed !== null &&
      editingMetric?.revenueAttributed !== undefined
      ? String(editingMetric.revenueAttributed)
      : ""
  );
  const [notes, setNotes] = useState(editingMetric?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewRatios = useMemo(() => {
    const spend = Math.max(0, Number(adSpend) || 0);
    const impr = Math.max(0, Math.trunc(Number(impressions) || 0));
    const clk = Math.max(0, Math.trunc(Number(clicks) || 0));
    const leads = Math.max(0, Math.trunc(Number(leadsCount) || 0));
    const conv = Math.max(0, Math.trunc(Number(conversions) || 0));
    const rev = revenueAttributed !== "" ? Math.max(0, Number(revenueAttributed) || 0) : null;

    return {
      ctr: impr > 0 ? Math.round((clk / impr) * 10000) / 100 : null,
      cpc: clk > 0 ? Math.round((spend / clk) * 100) / 100 : null,
      cpl: leads > 0 ? Math.round((spend / leads) * 100) / 100 : null,
      cvr: clk > 0 ? Math.round((conv / clk) * 10000) / 100 : null,
      roas: spend > 0 && rev !== null ? Math.round((rev / spend) * 100) / 100 : null,
    };
  }, [adSpend, impressions, clicks, leadsCount, conversions, revenueAttributed]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingMetric
        ? `/api/admin/marketing/metrics/${editingMetric.id}`
        : `/api/admin/marketing/campaigns/${campaignId}/metrics`;
      const method = editingMetric ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingMetric
            ? {
                dataSource,
                adSpend: Number(adSpend || 0),
                impressions: Number(impressions || 0),
                reach: Number(reach || 0),
                clicks: Number(clicks || 0),
                leadsCount: Number(leadsCount || 0),
                conversions: Number(conversions || 0),
                revenueAttributed:
                  revenueAttributed !== "" ? Number(revenueAttributed) : null,
                notes: notes.trim() || null,
              }
            : {
                reportingDate,
                source,
                dataSource,
                adSpend: Number(adSpend || 0),
                impressions: Number(impressions || 0),
                reach: Number(reach || 0),
                clicks: Number(clicks || 0),
                leadsCount: Number(leadsCount || 0),
                conversions: Number(conversions || 0),
                revenueAttributed:
                  revenueAttributed !== "" ? Number(revenueAttributed) : null,
                notes: notes.trim() || undefined,
              }
        ),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Unable to save campaign metrics.");
        return;
      }

      onSaved(
        editingMetric
          ? `Updated metrics for ${reportingDate}.`
          : `Logged metrics for ${reportingDate}.`
      );
    } catch {
      setError("Network error while saving metrics.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingMetric ? "Edit campaign metric" : "Log campaign metric"}
    >
      <div className="my-4 w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {editingMetric
                ? `Edit Metric Log (${editingMetric.reportingDate.slice(0, 10)})`
                : "Log Campaign Performance Metrics"}
            </h2>
            <p className="text-xs text-muted-foreground">
              CPC, CTR, CPL, conversion rate, and ROAS are calculated
              automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!editingMetric ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Reporting Date *
                </label>
                <input
                  type="date"
                  required
                  value={reportingDate}
                  onChange={(e) => setReportingDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Channel Source *
                </label>
                <select
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as CampaignPlatformValue)
                  }
                  className={INPUT_CLASS}
                >
                  {CAMPAIGN_PLATFORM_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {CAMPAIGN_PLATFORM_META[val].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Verification Source *
                </label>
                <select
                  value={dataSource}
                  onChange={(e) =>
                    setDataSource(
                      e.target.value as "MANUAL" | "PLATFORM_INTEGRATION"
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="MANUAL">Manual Entry</option>
                  <option value="PLATFORM_INTEGRATION">
                    Verified Platform Integration
                  </option>
                </select>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Verification Source *
              </label>
              <select
                value={dataSource}
                onChange={(e) =>
                  setDataSource(
                    e.target.value as "MANUAL" | "PLATFORM_INTEGRATION"
                  )
                }
                className={INPUT_CLASS}
              >
                <option value="MANUAL">Manual Entry</option>
                <option value="PLATFORM_INTEGRATION">
                  Verified Platform Integration
                </option>
              </select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client Ad Spend (INR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={adSpend}
                onChange={(e) => setAdSpend(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Impressions
              </label>
              <input
                type="number"
                min="0"
                value={impressions}
                onChange={(e) => setImpressions(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Reach
              </label>
              <input
                type="number"
                min="0"
                value={reach}
                onChange={(e) => setReach(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Clicks
              </label>
              <input
                type="number"
                min="0"
                value={clicks}
                onChange={(e) => setClicks(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Leads Generated
              </label>
              <input
                type="number"
                min="0"
                value={leadsCount}
                onChange={(e) => setLeadsCount(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Conversions / Sales
              </label>
              <input
                type="number"
                min="0"
                value={conversions}
                onChange={(e) => setConversions(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client Revenue Attributed (INR, Optional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={revenueAttributed}
                onChange={(e) => setRevenueAttributed(e.target.value)}
                placeholder="Client store/pipeline revenue attributed to ads (for ROAS)"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 rounded-xl border border-border bg-muted/30 p-3 text-center text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">CTR</p>
              <p className="font-semibold text-foreground">
                {previewRatios.ctr !== null ? `${previewRatios.ctr}%` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">CPC</p>
              <p className="font-semibold text-foreground">
                {previewRatios.cpc !== null ? formatINR(previewRatios.cpc) : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">CPL</p>
              <p className="font-semibold text-foreground">
                {previewRatios.cpl !== null ? formatINR(previewRatios.cpl) : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">CVR</p>
              <p className="font-semibold text-foreground">
                {previewRatios.cvr !== null ? `${previewRatios.cvr}%` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">ROAS</p>
              <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                {previewRatios.roas !== null ? `${previewRatios.roas}x` : "—"}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Performance Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Creative winner notes, CPA shifts, or audience tweaks..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Save Metrics"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CampaignDetailWorkspace({
  initialCampaign,
  initialCreatives,
  creativeCatalogs,
  canCreateMetric,
  canUpdateMetric,
  canDeleteMetric,
}: CampaignDetailWorkspaceProps) {
  const router = useRouter();
  const [campaign, setCampaign] =
    useState<CampaignDetailRecord>(initialCampaign);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMetric, setEditingMetric] =
    useState<CampaignMetricRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function reloadMetrics(successText?: string) {
    try {
      const response = await fetch(
        `/api/admin/marketing/campaigns/${campaign.id}/metrics`
      );
      const payload = (await response.json()) as {
        ok: boolean;
        totals?: CampaignDetailRecord["totals"];
        metrics?: CampaignMetricRecord[];
      };
      if (response.ok && payload.ok && payload.totals && payload.metrics) {
        setCampaign((prev) => ({
          ...prev,
          totals: payload.totals!,
          metrics: payload.metrics!,
          metricsCount: payload.metrics!.length,
        }));
      }
      if (successText) {
        setFeedback({ type: "success", text: successText });
      }
      router.refresh();
    } catch {
      // keep existing state on transient error
    }
  }

  async function handleDeleteMetric(m: CampaignMetricRecord) {
    if (
      !window.confirm(
        `Delete metric log for ${formatShortDate(m.reportingDate)} (${CAMPAIGN_PLATFORM_META[m.source].label})?`
      )
    ) {
      return;
    }
    setDeletingId(m.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/marketing/metrics/${m.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete metric log.",
        });
        return;
      }
      await reloadMetrics(
        `Deleted metric log (${formatShortDate(m.reportingDate)}).`
      );
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting metric log.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const statusMeta = CAMPAIGN_STATUS_META[campaign.status];
  const platformMeta = CAMPAIGN_PLATFORM_META[campaign.platform];
  const { totals } = campaign;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/marketing"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Campaigns
            </Link>
            <span className="rounded-md bg-muted px-2 py-1 text-xs font-mono text-muted-foreground">
              {campaign.campaignCode}
            </span>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${platformMeta.badgeClass}`}
            >
              {platformMeta.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
              />
              {statusMeta.label}
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {campaign.name}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <Link
              href={`/admin/clients/${campaign.clientId}`}
              className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
            >
              <Building2 className="h-3.5 w-3.5" />
              {campaign.clientName}
            </Link>
            {campaign.clientServiceLabel ? (
              <span>· {campaign.clientServiceLabel}</span>
            ) : null}
            {campaign.objective ? (
              <span>· Objective: {campaign.objective}</span>
            ) : null}
            {campaign.landingPageUrl ? (
              <a
                href={campaign.landingPageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Landing Page <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        {canCreateMetric && !campaign.archivedAt ? (
          <Button
            onClick={() => {
              setEditingMetric(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Log Metrics
          </Button>
        ) : null}
      </div>

      {/* Ad Spend Isolation Callout */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-xs text-sky-900 dark:text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <span>
          Client ad spend and client attributed revenue shown here measure
          media campaign performance only and remain strictly isolated from
          YUGCREST agency billing.
        </span>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Client Ad Spend</p>
          <p className="mt-1 text-xl font-bold text-foreground">
            {formatINR(totals.adSpend)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {campaign.plannedAdBudget !== null
              ? `of ${formatINR(campaign.plannedAdBudget)} (${totals.budgetUtilizationPercent ?? 0}%)`
              : "No planned budget cap"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Impressions</p>
          <p className="mt-1 text-xl font-bold text-foreground">
            {totals.impressions.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Reach: {totals.reach.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Clicks &amp; CTR</p>
          <p className="mt-1 text-xl font-bold text-foreground">
            {totals.clicks.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            CTR {totals.avgCtr !== null ? `${totals.avgCtr}%` : "—"} · CPC{" "}
            {totals.avgCpc !== null ? formatINR(totals.avgCpc) : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Leads &amp; CPL</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {totals.leadsCount.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Avg CPL {totals.avgCpl !== null ? formatINR(totals.avgCpl) : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Conversions</p>
          <p className="mt-1 text-xl font-bold text-foreground">
            {totals.conversions.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            CVR{" "}
            {totals.avgConversionRate !== null
              ? `${totals.avgConversionRate}%`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Client ROAS</p>
          <p className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {totals.roas !== null ? `${totals.roas}x` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Rev: {formatINR(totals.revenueAttributed)}
          </p>
        </div>
      </div>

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

      {/* Time-Series Metrics Ledger */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-foreground">
              Performance Log History ({campaign.metrics.length})
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            Sorted newest reporting date first
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Date &amp; Source</th>
                <th className="px-4 py-3 text-right">Ad Spend</th>
                <th className="px-4 py-3 text-right">Impr / Reach</th>
                <th className="px-4 py-3 text-right">Clicks / CTR / CPC</th>
                <th className="px-4 py-3 text-right">Leads / CPL</th>
                <th className="px-4 py-3 text-right">Conv / CVR</th>
                <th className="px-4 py-3 text-right">Rev / ROAS</th>
                {canUpdateMetric || canDeleteMetric ? (
                  <th className="px-4 py-3 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {campaign.metrics.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdateMetric || canDeleteMetric ? 8 : 7}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No performance metrics logged yet. Click &ldquo;Log Metrics&rdquo;
                    to record your first reporting snapshot.
                  </td>
                </tr>
              ) : (
                campaign.metrics.map((m) => (
                  <tr key={m.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">
                        {formatShortDate(m.reportingDate)}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">
                          {CAMPAIGN_PLATFORM_META[m.source].label}
                        </span>
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            m.dataSource === "PLATFORM_INTEGRATION"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {m.dataSource === "PLATFORM_INTEGRATION"
                            ? "Verified Integration"
                            : "Manual"}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground">
                      {formatINR(m.adSpend)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-medium text-foreground">
                        {m.impressions.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Reach {m.reach.toLocaleString("en-IN")}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-medium text-foreground">
                        {m.clicks.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.ctr !== null ? `${m.ctr}%` : "—"} ·{" "}
                        {m.cpc !== null ? formatINR(m.cpc) : "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {m.leadsCount}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.cpl !== null ? formatINR(m.cpl) : "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-medium text-foreground">
                        {m.conversions}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.conversionRate !== null
                          ? `${m.conversionRate}%`
                          : "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {m.roas !== null ? `${m.roas}x` : "—"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.revenueAttributed !== null
                          ? formatINR(m.revenueAttributed)
                          : "—"}
                      </p>
                    </td>
                    {canUpdateMetric || canDeleteMetric ? (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {canUpdateMetric ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingMetric(m);
                                setModalOpen(true);
                              }}
                              title="Edit metrics"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          {canDeleteMetric ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={deletingId === m.id}
                              onClick={() => void handleDeleteMetric(m)}
                              title="Delete metric log"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Linked Creatives & Approvals */}
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6">
        <div className="border-b border-border pb-3">
          <h2 className="text-base font-semibold text-foreground">
            Campaign Creatives &amp; Approvals ({initialCreatives.total})
          </h2>
          <p className="text-xs text-muted-foreground">
            Ad assets, reels, copy, and landing pages tied to{" "}
            {campaign.campaignCode}.
          </p>
        </div>

        <CreativesPipeline
          initialData={initialCreatives}
          catalogs={creativeCatalogs}
          scopedClientId={campaign.clientId}
          scopedCampaignId={campaign.id}
          canCreate={canCreateMetric}
          canUpdate={canUpdateMetric}
          canDelete={canDeleteMetric}
        />
      </section>

      {modalOpen ? (
        <MetricFormModal
          key={editingMetric?.id ?? "new"}
          campaignId={campaign.id}
          defaultSource={campaign.platform}
          editingMetric={editingMetric}
          onClose={() => {
            setModalOpen(false);
            setEditingMetric(null);
          }}
          onSaved={(msg) => {
            setModalOpen(false);
            setEditingMetric(null);
            void reloadMetrics(msg);
          }}
        />
      ) : null}
    </div>
  );
}
