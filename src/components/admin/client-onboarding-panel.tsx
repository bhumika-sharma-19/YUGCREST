"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  ShieldAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClientOnboardingRecord } from "@/lib/onboarding/service";

interface ClientOnboardingPanelProps {
  clientId: string;
  initialOnboarding: ClientOnboardingRecord | null;
  canUpdate: boolean;
  canOverride: boolean;
  onUpdated?: () => void;
}

const STATUS_BADGE: Record<ClientOnboardingRecord["status"], string> = {
  NOT_STARTED: "border-border bg-muted text-muted-foreground",
  IN_PROGRESS:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  COMPLETED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OVERRIDDEN:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

export function ClientOnboardingPanel({
  clientId,
  initialOnboarding,
  canUpdate,
  canOverride,
  onUpdated,
}: ClientOnboardingPanelProps) {
  const router = useRouter();
  const [onboarding, setOnboarding] = useState<ClientOnboardingRecord | null>(
    initialOnboarding
  );
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [overriding, setOverriding] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  if (!onboarding) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-xs text-muted-foreground">
        Onboarding checklist unavailable for archived client.
      </div>
    );
  }

  async function handleToggle(itemId: string, nextCompleted: boolean) {
    setTogglingId(itemId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/clients/${clientId}/onboarding`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_item",
          itemId,
          isCompleted: nextCompleted,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        onboarding?: ClientOnboardingRecord;
        autoCreatedProject?: {
          created: boolean;
          projectId: string | null;
          projectCode: string | null;
          blockedByContract?: boolean;
          skippedReason?: string;
        } | null;
      };

      if (!response.ok || !payload.ok || !payload.onboarding) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update onboarding item.",
        });
        return;
      }

      setOnboarding(payload.onboarding);

      if (payload.autoCreatedProject?.created) {
        setFeedback({
          type: "success",
          text: `Onboarding complete! Project ${payload.autoCreatedProject.projectCode} and service templates were created automatically.`,
        });
      } else if (payload.autoCreatedProject?.blockedByContract) {
        setFeedback({
          type: "info",
          text: "All required onboarding items are done. Waiting for a signed/active contract before automated project creation.",
        });
      } else {
        setFeedback({
          type: "success",
          text: nextCompleted
            ? "Checklist item completed."
            : "Checklist item reopened.",
        });
      }

      onUpdated?.();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating onboarding.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleOverrideSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOverriding(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/clients/${clientId}/onboarding`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "override_project",
          reason: overrideReason,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        onboarding?: ClientOnboardingRecord;
        projectResult?: {
          created: boolean;
          projectId: string | null;
          projectCode: string | null;
          skippedReason?: string;
        };
      };

      if (!response.ok || !payload.ok || !payload.onboarding) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to override onboarding.",
        });
        return;
      }

      setOnboarding(payload.onboarding);
      setShowOverrideModal(false);
      setOverrideReason("");
      setFeedback({
        type: payload.projectResult?.created ? "success" : "info",
        text: payload.projectResult?.created
          ? `Admin override audited. Project ${payload.projectResult.projectCode} created.`
          : (payload.projectResult?.skippedReason ?? "Override recorded."),
      });
      onUpdated?.();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while overriding onboarding.",
      });
    } finally {
      setOverriding(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-start gap-2.5">
          <ClipboardCheck className="mt-0.5 h-5 w-5 text-indigo-600" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Client Onboarding Checklist
              </h2>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_BADGE[onboarding.status]}`}
              >
                {onboarding.status.replaceAll("_", " ")}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {onboarding.completedRequiredItems} of {onboarding.requiredItems}{" "}
              required items completed ({onboarding.completedItems}/
              {onboarding.totalItems} total)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onboarding.projectId ? (
            <Link
              href={`/admin/projects/${onboarding.projectId}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Project: {onboarding.projectCode ?? "Open"}
            </Link>
          ) : canOverride ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowOverrideModal(true)}
            >
              <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
              Override &amp; Create Project
            </Button>
          ) : null}
        </div>
      </div>

      {/* Progress bar */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Onboarding Progress</span>
          <span className="font-semibold text-foreground">
            {onboarding.progressPercent}%
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${onboarding.progressPercent}%` }}
          />
        </div>
      </div>

      {onboarding.requireSignedContract && !onboarding.hasSignedContract ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Business rules require a signed/active contract before automatic
            project creation triggers upon onboarding completion.
          </span>
        </div>
      ) : null}

      {onboarding.overrideReason ? (
        <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
          <strong className="text-foreground">Admin Override Reason:</strong>{" "}
          {onboarding.overrideReason}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : feedback.type === "info"
                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="divide-y divide-border rounded-xl border border-border">
        {onboarding.items.map((item) => {
          const isBusy = togglingId === item.id;
          return (
            <label
              key={item.id}
              className={`flex items-start gap-3 p-3.5 transition ${
                canUpdate ? "cursor-pointer hover:bg-muted/30" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={item.isCompleted}
                disabled={!canUpdate || isBusy}
                onChange={(e) => void handleToggle(item.id, e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-input accent-emerald-600"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-sm font-medium ${
                      item.isCompleted
                        ? "line-through text-muted-foreground"
                        : "text-foreground"
                    }`}
                  >
                    {item.title}
                  </span>
                  {item.category ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {item.category}
                    </span>
                  ) : null}
                  {item.isRequired ? (
                    <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                      Required
                    </span>
                  ) : (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      Optional
                    </span>
                  )}
                </div>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.description}
                  </p>
                ) : null}
              </div>
            </label>
          );
        })}
      </div>

      {/* Override Modal */}
      {showOverrideModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-semibold text-foreground">
                Override Onboarding &amp; Create Project
              </h3>
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleOverrideSubmit} className="mt-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Bypassing incomplete onboarding steps or contract prerequisites
                is recorded in the permanent Audit Log.
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Audit Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Executive approval to kick off discovery while paperwork completes."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowOverrideModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={overriding}>
                  {overriding ? "Creating Project..." : "Confirm Override & Create"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
