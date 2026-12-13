"use client";

import { useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Megaphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  CampaignCatalogData,
  CampaignSummaryRecord,
} from "@/lib/marketing/campaigns";
import {
  CAMPAIGN_PLATFORM_META,
  CAMPAIGN_PLATFORM_VALUES,
  CAMPAIGN_STATUS_META,
  CAMPAIGN_STATUS_VALUES,
  type CampaignPlatformValue,
  type CampaignStatusValue,
} from "@/lib/marketing/schema";

interface CampaignFormModalProps {
  catalogs: CampaignCatalogData;
  editingCampaign: CampaignSummaryRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function CampaignFormModal({
  catalogs,
  editingCampaign,
  onClose,
  onSaved,
}: CampaignFormModalProps) {
  const [name, setName] = useState(editingCampaign?.name ?? "");
  const [clientId, setClientId] = useState(
    editingCampaign?.clientId ?? catalogs.clients[0]?.id ?? ""
  );
  const [clientServiceId, setClientServiceId] = useState(
    editingCampaign?.clientServiceId ?? ""
  );
  const [platform, setPlatform] = useState<CampaignPlatformValue>(
    editingCampaign?.platform ?? "META"
  );
  const [status, setStatus] = useState<CampaignStatusValue>(
    editingCampaign?.status ?? "PLANNED"
  );
  const [objective, setObjective] = useState(editingCampaign?.objective ?? "");
  const [plannedAdBudget, setPlannedAdBudget] = useState(
    editingCampaign?.plannedAdBudget !== null &&
      editingCampaign?.plannedAdBudget !== undefined
      ? String(editingCampaign.plannedAdBudget)
      : ""
  );
  const [startDate, setStartDate] = useState(
    editingCampaign?.startDate ? editingCampaign.startDate.slice(0, 10) : ""
  );
  const [endDate, setEndDate] = useState(
    editingCampaign?.endDate ? editingCampaign.endDate.slice(0, 10) : ""
  );
  const [landingPageUrl, setLandingPageUrl] = useState(
    editingCampaign?.landingPageUrl ?? ""
  );
  const [notes, setNotes] = useState(editingCampaign?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientServices = useMemo(
    () => catalogs.clientServices.filter((cs) => cs.clientId === clientId),
    [catalogs.clientServices, clientId]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingCampaign
        ? `/api/admin/marketing/campaigns/${editingCampaign.id}`
        : "/api/admin/marketing/campaigns";
      const method = editingCampaign ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingCampaign
            ? {
                action: "update",
                name,
                clientServiceId: clientServiceId || null,
                platform,
                status,
                objective: objective.trim() || null,
                plannedAdBudget:
                  plannedAdBudget !== "" ? Number(plannedAdBudget) : null,
                startDate: startDate || null,
                endDate: endDate || null,
                landingPageUrl: landingPageUrl.trim() || null,
                notes: notes.trim() || null,
              }
            : {
                name,
                clientId,
                clientServiceId: clientServiceId || undefined,
                platform,
                status,
                objective: objective.trim() || undefined,
                plannedAdBudget:
                  plannedAdBudget !== "" ? Number(plannedAdBudget) : undefined,
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                landingPageUrl: landingPageUrl.trim() || undefined,
                notes: notes.trim() || undefined,
              }
        ),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        campaign?: CampaignSummaryRecord;
      };

      if (!response.ok || !payload.ok || !payload.campaign) {
        setError(payload.error ?? "Unable to save campaign.");
        return;
      }

      onSaved(
        editingCampaign
          ? `Updated campaign '${payload.campaign.name}'.`
          : `Created campaign ${payload.campaign.campaignCode} '${payload.campaign.name}'.`
      );
    } catch {
      setError("Network error while saving campaign.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingCampaign ? "Edit campaign" : "Create campaign"}
    >
      <div className="my-4 w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Megaphone className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {editingCampaign
                  ? `Edit Campaign — ${editingCampaign.campaignCode}`
                  : "New Marketing Campaign"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Client media/ad spend budgets are tracked separately from
                YUGCREST agency revenue.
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
                Campaign Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Meta Lead Gen — Mumbai Real Estate"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client *
              </label>
              <select
                required
                disabled={Boolean(editingCampaign)}
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setClientServiceId("");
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
                Linked Client Service (Optional)
              </label>
              <select
                value={clientServiceId}
                onChange={(e) => setClientServiceId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">General client campaign</option>
                {clientServices.map((cs) => (
                  <option key={cs.id} value={cs.id}>
                    {cs.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Platform *
              </label>
              <select
                value={platform}
                onChange={(e) =>
                  setPlatform(e.target.value as CampaignPlatformValue)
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
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as CampaignStatusValue)
                }
                className={INPUT_CLASS}
              >
                {CAMPAIGN_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {CAMPAIGN_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Planned Client Ad Budget (INR)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={plannedAdBudget}
                onChange={(e) => setPlannedAdBudget(e.target.value)}
                placeholder="Client media budget (not agency fee)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Campaign Objective
              </label>
              <input
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="e.g. Qualified Leads, ROAS 4x, Organic Traffic"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Landing Page / Destination URL
              </label>
              <input
                type="url"
                value={landingPageUrl}
                onChange={(e) => setLandingPageUrl(e.target.value)}
                placeholder="https://client-site.com/offer"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Strategy &amp; Targeting Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
                : editingCampaign
                  ? "Save Changes"
                  : "Create Campaign"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
