"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Edit3,
  ExternalLink,
  LayoutGrid,
  List,
  Palette,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import type {
  CreativeCatalogData,
  CreativeRecord,
  ListCreativesResult,
} from "@/lib/marketing/creatives";
import {
  CAMPAIGN_PLATFORM_META,
  CAMPAIGN_PLATFORM_VALUES,
  CREATIVE_STATUS_META,
  CREATIVE_STATUS_VALUES,
  CREATIVE_TYPE_META,
  CREATIVE_TYPE_VALUES,
  type CampaignPlatformValue,
  type CreativeStatusValue,
  type CreativeTypeValue,
} from "@/lib/marketing/schema";

interface CreativesPipelineProps {
  initialData: ListCreativesResult;
  catalogs: CreativeCatalogData;
  scopedClientId?: string;
  scopedCampaignId?: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function nextStage(current: CreativeStatusValue): CreativeStatusValue | null {
  const idx = CREATIVE_STATUS_VALUES.indexOf(current);
  if (idx < 0 || idx >= CREATIVE_STATUS_VALUES.length - 1) return null;
  return CREATIVE_STATUS_VALUES[idx + 1] ?? null;
}

function CreativeFormModal({
  catalogs,
  scopedClientId,
  scopedCampaignId,
  editingCreative,
  onClose,
  onSaved,
}: {
  catalogs: CreativeCatalogData;
  scopedClientId?: string;
  scopedCampaignId?: string;
  editingCreative: CreativeRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [title, setTitle] = useState(editingCreative?.title ?? "");
  const [clientId, setClientId] = useState(
    editingCreative?.clientId ??
      scopedClientId ??
      catalogs.clients[0]?.id ??
      ""
  );
  const [campaignId, setCampaignId] = useState(
    editingCreative?.campaignId ?? scopedCampaignId ?? ""
  );
  const [creativeType, setCreativeType] = useState<CreativeTypeValue>(
    editingCreative?.creativeType ?? "IMAGE"
  );
  const [platform, setPlatform] = useState<string>(
    editingCreative?.platform ?? ""
  );
  const [status, setStatus] = useState<CreativeStatusValue>(
    editingCreative?.status ?? "IDEA"
  );
  const [scheduledDate, setScheduledDate] = useState(
    editingCreative?.scheduledDate
      ? editingCreative.scheduledDate.slice(0, 10)
      : ""
  );
  const [assetUrl, setAssetUrl] = useState(editingCreative?.assetUrl ?? "");
  const [caption, setCaption] = useState(editingCreative?.caption ?? "");
  const [notes, setNotes] = useState(editingCreative?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientCampaigns = useMemo(
    () => catalogs.campaigns.filter((c) => c.clientId === clientId),
    [catalogs.campaigns, clientId]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingCreative
        ? `/api/admin/marketing/creatives/${editingCreative.id}`
        : "/api/admin/marketing/creatives";
      const method = editingCreative ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingCreative
            ? {
                title,
                campaignId: campaignId || null,
                creativeType,
                platform: platform || null,
                status,
                scheduledDate: scheduledDate || null,
                assetUrl: assetUrl.trim() || null,
                caption: caption.trim() || null,
                notes: notes.trim() || null,
              }
            : {
                title,
                clientId,
                campaignId: campaignId || undefined,
                creativeType,
                platform: platform || undefined,
                status,
                scheduledDate: scheduledDate || undefined,
                assetUrl: assetUrl.trim() || undefined,
                caption: caption.trim() || undefined,
                notes: notes.trim() || undefined,
              }
        ),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        creative?: CreativeRecord;
      };
      if (!response.ok || !payload.ok || !payload.creative) {
        setError(payload.error ?? "Unable to save creative asset.");
        return;
      }

      onSaved(
        editingCreative
          ? `Updated creative '${payload.creative.title}'.`
          : `Added creative '${payload.creative.title}' (${CREATIVE_STATUS_META[payload.creative.status].label}).`
      );
    } catch {
      setError("Network error while saving creative asset.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingCreative ? "Edit creative asset" : "Add creative asset"}
    >
      <div className="my-4 w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {editingCreative ? "Edit Creative Asset" : "New Creative Brief"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Track deliverables from Ideation → Design → Client Review →
                Published.
              </p>
            </div>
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Diwali Offer Carousel v2"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client *
              </label>
              <select
                required
                disabled={Boolean(editingCreative || scopedClientId)}
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setCampaignId("");
                }}
                className={INPUT_CLASS}
              >
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientCode} — {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Linked Campaign (Optional)
              </label>
              <select
                disabled={Boolean(scopedCampaignId)}
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Standalone content piece</option>
                {clientCampaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.campaignCode} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Format / Type *
              </label>
              <select
                value={creativeType}
                onChange={(e) =>
                  setCreativeType(e.target.value as CreativeTypeValue)
                }
                className={INPUT_CLASS}
              >
                {CREATIVE_TYPE_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {CREATIVE_TYPE_META[val]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Unspecified</option>
                {CAMPAIGN_PLATFORM_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {CAMPAIGN_PLATFORM_META[val].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Workflow Stage
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as CreativeStatusValue)
                }
                className={INPUT_CLASS}
              >
                {CREATIVE_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {CREATIVE_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Scheduled Go-Live Date
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Asset / Figma / Drive Preview URL
              </label>
              <input
                type="url"
                value={assetUrl}
                onChange={(e) => setAssetUrl(e.target.value)}
                placeholder="https://www.figma.com/file/..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Ad / Social Caption Copy
              </label>
              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Primary text, CTA hook, hashtags..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Review Feedback / Internal Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Client approval comments, revision requests..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : editingCreative
                  ? "Save Changes"
                  : "Create Creative"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CreativesPipeline({
  initialData,
  catalogs,
  scopedClientId,
  scopedCampaignId,
  canCreate,
  canUpdate,
  canDelete,
}: CreativesPipelineProps) {
  const [creatives, setCreatives] = useState<CreativeRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);
  const [viewMode, setViewMode] = useState<"board" | "calendar">("board");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [clientFilter, setClientFilter] = useState(scopedClientId ?? "");

  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCreative, setEditingCreative] =
    useState<CreativeRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchCreatives(overrides?: {
    search?: string;
    creativeType?: string;
    clientId?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qType = overrides?.creativeType ?? typeFilter;
    const qClient = scopedClientId ?? overrides?.clientId ?? clientFilter;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qType) params.set("creativeType", qType);
    if (qClient) params.set("clientId", qClient);
    if (scopedCampaignId) params.set("campaignId", scopedCampaignId);

    try {
      const response = await fetch(
        `/api/admin/marketing/creatives?${params.toString()}`
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListCreativesResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load creatives.",
        });
        return;
      }

      setCreatives(payload.items);
      if (payload.statusCounts) setStatusCounts(payload.statusCounts);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading creatives.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchCreatives();
  }

  async function handleAdvanceStage(
    creative: CreativeRecord,
    targetStatus: CreativeStatusValue
  ) {
    setBusyId(creative.id);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/marketing/creatives/${creative.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: targetStatus }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update creative status.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: `Moved '${creative.title}' to ${CREATIVE_STATUS_META[targetStatus].label}.`,
      });
      await fetchCreatives();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating creative status.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(creative: CreativeRecord) {
    if (!window.confirm(`Delete creative '${creative.title}'?`)) {
      return;
    }

    setBusyId(creative.id);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/marketing/creatives/${creative.id}`,
        { method: "DELETE" }
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete creative.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: `Deleted creative '${creative.title}'.`,
      });
      await fetchCreatives();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting creative.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("board")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "board"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Approval Pipeline
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "calendar"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Content Calendar
          </button>
        </div>

        {canCreate ? (
          <Button
            size="sm"
            onClick={() => {
              setEditingCreative(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            New Creative
          </Button>
        ) : null}
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creative title, caption, notes..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            const val = e.target.value;
            setTypeFilter(val);
            void fetchCreatives({ creativeType: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Formats</option>
          {CREATIVE_TYPE_VALUES.map((t) => (
            <option key={t} value={t}>
              {CREATIVE_TYPE_META[t]}
            </option>
          ))}
        </select>

        {!scopedClientId ? (
          <select
            value={clientFilter}
            onChange={(e) => {
              const val = e.target.value;
              setClientFilter(val);
              void fetchCreatives({ clientId: val });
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
        ) : (
          <div />
        )}

        <Button type="submit" variant="secondary" disabled={loading}>
          {loading ? "Filtering..." : "Filter"}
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

      {viewMode === "board" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CREATIVE_STATUS_VALUES.map((stage) => {
            const meta = CREATIVE_STATUS_META[stage];
            const columnItems = creatives.filter((c) => c.status === stage);
            return (
              <div
                key={stage}
                className="flex flex-col rounded-2xl border border-border bg-muted/20 p-4"
              >
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                    <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">
                      {meta.label}
                    </h3>
                  </div>
                  <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {statusCounts[stage] ?? columnItems.length}
                  </span>
                </div>

                <div className="mt-3 space-y-2.5">
                  {columnItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No deliverables in {meta.label.toLowerCase()}.
                    </p>
                  ) : (
                    columnItems.map((item) => {
                      const next = nextStage(item.status);
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-border bg-card p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground">
                              {item.title}
                            </p>
                            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {CREATIVE_TYPE_META[item.creativeType]}
                            </span>
                          </div>

                          <p className="text-[11px] text-muted-foreground">
                            {item.clientName}
                            {item.campaignName ? ` · ${item.campaignName}` : ""}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            {item.platform ? (
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${CAMPAIGN_PLATFORM_META[item.platform as CampaignPlatformValue].badgeClass}`}
                              >
                                {
                                  CAMPAIGN_PLATFORM_META[
                                    item.platform as CampaignPlatformValue
                                  ].label
                                }
                              </span>
                            ) : null}
                            {item.scheduledDate ? (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {formatShortDate(item.scheduledDate)}
                              </span>
                            ) : null}
                          </div>

                          {item.notes ? (
                            <p className="line-clamp-2 text-[11px] text-muted-foreground italic">
                              &ldquo;{item.notes}&rdquo;
                            </p>
                          ) : null}

                          <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                            <div className="flex items-center gap-1">
                              {item.assetUrl ? (
                                <a
                                  href={item.assetUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[10px] font-medium text-foreground hover:bg-muted"
                                >
                                  Asset <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              ) : null}
                              {canUpdate ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCreative(item);
                                    setModalOpen(true);
                                  }}
                                  className="rounded border border-border p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                  title="Edit creative"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => void handleDelete(item)}
                                  className="rounded border border-border p-1 text-muted-foreground hover:bg-muted hover:text-rose-600"
                                  title="Delete creative"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              ) : null}
                            </div>

                            {canUpdate && next ? (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() =>
                                  void handleAdvanceStage(item, next)
                                }
                                className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/10 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                              >
                                {CREATIVE_STATUS_META[next].label}
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 font-semibold tracking-wide text-muted-foreground uppercase">
                  <th className="px-4 py-3">Scheduled Date</th>
                  <th className="px-4 py-3">Creative Title</th>
                  <th className="px-4 py-3">Client / Campaign</th>
                  <th className="px-4 py-3">Format &amp; Platform</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {creatives.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      No creatives match the current filter.
                    </td>
                  </tr>
                ) : (
                  creatives.map((item) => {
                    const meta = CREATIVE_STATUS_META[item.status];
                    return (
                      <tr key={item.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-medium text-foreground">
                          {formatShortDate(item.scheduledDate)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">
                            {item.title}
                          </p>
                          {item.caption ? (
                            <p className="line-clamp-1 text-muted-foreground">
                              {item.caption}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/admin/clients/${item.clientId}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {item.clientName}
                          </Link>
                          {item.campaignId ? (
                            <p className="text-muted-foreground">
                              <Link
                                href={`/admin/marketing/${item.campaignId}`}
                                className="hover:underline"
                              >
                                {item.campaignName}
                              </Link>
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">
                            {CREATIVE_TYPE_META[item.creativeType]}
                          </p>
                          <p className="text-muted-foreground">
                            {item.platform
                              ? CAMPAIGN_PLATFORM_META[item.platform].label
                              : "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${meta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                            />
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.assetUrl ? (
                              <a
                                href={item.assetUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground"
                                title="Open asset"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : null}
                            {canUpdate ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingCreative(item);
                                  setModalOpen(true);
                                }}
                                title="Edit creative"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === item.id}
                                onClick={() => void handleDelete(item)}
                                title="Delete creative"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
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
      )}

      {modalOpen ? (
        <CreativeFormModal
          key={editingCreative?.id ?? "new"}
          catalogs={catalogs}
          scopedClientId={scopedClientId}
          scopedCampaignId={scopedCampaignId}
          editingCreative={editingCreative}
          onClose={() => {
            setModalOpen(false);
            setEditingCreative(null);
          }}
          onSaved={(msg) => {
            setModalOpen(false);
            setEditingCreative(null);
            setFeedback({ type: "success", text: msg });
            void fetchCreatives();
          }}
        />
      ) : null}
    </div>
  );
}
