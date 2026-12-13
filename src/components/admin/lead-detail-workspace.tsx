"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquare,
  PhoneCall,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { MeetingsPanel } from "@/components/admin/meetings-panel";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  LEAD_ACTIVITY_TYPE_VALUES,
  LEAD_STATUS_META,
  LEAD_STATUS_VALUES,
  PREFERRED_CONTACT_METHOD_VALUES,
  type LeadActivityTypeInput,
  type LeadStatusValue,
} from "@/lib/leads/schema";
import type {
  LeadActivityRecord,
  LeadCatalogData,
  LeadDetailRecord,
  LeadRecord,
} from "@/lib/leads/service";

interface LeadDetailWorkspaceProps {
  initialLead: LeadDetailRecord;
  catalogs: LeadCatalogData;
  canUpdate: boolean;
  canArchive: boolean;
  canConvert: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function formatDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function formatDateTimeDisplay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function ActivityIcon({ type }: { type: LeadActivityRecord["type"] }) {
  switch (type) {
    case "CALL":
      return <PhoneCall className="h-3.5 w-3.5 text-emerald-600" />;
    case "EMAIL":
      return <Mail className="h-3.5 w-3.5 text-sky-600" />;
    case "MEETING":
      return <CalendarClock className="h-3.5 w-3.5 text-amber-600" />;
    case "STATUS_CHANGE":
      return <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-600" />;
    case "SYSTEM":
      return <Sparkles className="h-3.5 w-3.5 text-slate-500" />;
    default:
      return <MessageSquare className="h-3.5 w-3.5 text-violet-600" />;
  }
}

export function LeadDetailWorkspace({
  initialLead,
  catalogs,
  canUpdate,
  canArchive,
  canConvert,
}: LeadDetailWorkspaceProps) {
  const router = useRouter();
  const [lead, setLead] = useState<LeadDetailRecord>(initialLead);

  // Profile form state
  const [fullName, setFullName] = useState(initialLead.fullName);
  const [businessName, setBusinessName] = useState(
    initialLead.businessName ?? ""
  );
  const [email, setEmail] = useState(initialLead.email);
  const [phone, setPhone] = useState(initialLead.phone ?? "");
  const [preferredContactMethod, setPreferredContactMethod] = useState<string>(
    initialLead.preferredContactMethod ?? ""
  );
  const [source, setSource] = useState(initialLead.source);
  const [interestedServiceId, setInterestedServiceId] = useState(
    initialLead.interestedServiceId ?? ""
  );
  const [interestedServiceText, setInterestedServiceText] = useState(
    initialLead.interestedServiceText ?? ""
  );
  const [estimatedBudget, setEstimatedBudget] = useState(
    initialLead.estimatedBudget !== null
      ? String(initialLead.estimatedBudget)
      : ""
  );
  const [budgetLabel, setBudgetLabel] = useState(initialLead.budgetLabel ?? "");
  const [assignedToId, setAssignedToId] = useState(
    initialLead.assignedToId ?? ""
  );
  const [followUpDate, setFollowUpDate] = useState(
    formatDateInput(initialLead.followUpDate)
  );
  const [lostReasonEdit, setLostReasonEdit] = useState(
    initialLead.lostReason ?? ""
  );
  const [projectDescription, setProjectDescription] = useState(
    initialLead.projectDescription ?? ""
  );
  const [notes, setNotes] = useState(initialLead.notes ?? "");

  // Activity form state
  const [activityType, setActivityType] =
    useState<LeadActivityTypeInput>("NOTE");
  const [activitySubject, setActivitySubject] = useState("");
  const [activityDescription, setActivityDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [nextFollowUpDate, setNextFollowUpDate] = useState("");
  const [markCompleted, setMarkCompleted] = useState(true);
  const [moveToMeetingScheduled, setMoveToMeetingScheduled] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingStage, setSavingStage] = useState(false);
  const [savingActivity, setSavingActivity] = useState(false);
  const [togglingActivityId, setTogglingActivityId] = useState<string | null>(
    null
  );
  const [lostPrompt, setLostPrompt] = useState<{ reason: string } | null>(null);
  const [convertPrompt, setConvertPrompt] = useState<{
    companyName: string;
    contactName: string;
    email: string;
    phone: string;
    industry: string;
    gstNumber: string;
    address: string;
    accountManagerId: string;
    notes: string;
  } | null>(null);
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function refreshDetail() {
    const response = await fetch(`/api/admin/leads/${lead.id}`);
    const payload = (await response.json()) as {
      ok: boolean;
      lead?: LeadDetailRecord;
    };
    if (response.ok && payload.ok && payload.lead) {
      setLead(payload.lead);
      setFollowUpDate(formatDateInput(payload.lead.followUpDate));
      setLostReasonEdit(payload.lead.lostReason ?? "");
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          fullName,
          businessName: businessName || null,
          email,
          phone: phone || null,
          preferredContactMethod: preferredContactMethod || null,
          source,
          interestedServiceId: interestedServiceId || null,
          interestedServiceText: interestedServiceText || null,
          estimatedBudget: estimatedBudget || null,
          budgetLabel: budgetLabel || null,
          assignedToId: assignedToId || null,
          followUpDate: followUpDate || null,
          lostReason:
            lead.status === "LOST" ? lostReasonEdit || null : undefined,
          projectDescription: projectDescription || null,
          notes: notes || null,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        lead?: LeadRecord;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save lead changes.",
        });
        return;
      }

      await refreshDetail();
      setFeedback({ type: "success", text: "Lead details updated." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while saving lead changes.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function applyStageOrArchive(
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setSavingStage(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update lead.",
        });
        return;
      }

      await refreshDetail();
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating lead.",
      });
    } finally {
      setSavingStage(false);
    }
  }

  function handleStageSelect(nextStatus: LeadStatusValue) {
    if (nextStatus === lead.status) return;
    if (nextStatus === "LOST") {
      setLostPrompt({ reason: lead.lostReason ?? "" });
      return;
    }

    const message =
      nextStatus === "WON" && !lead.convertedClient && !lead.archivedAt
        ? "Lead marked as Won and converted to client."
        : `Moved lead stage to ${LEAD_STATUS_META[nextStatus].label}.`;

    void applyStageOrArchive(
      { action: "update", status: nextStatus },
      message
    );
  }

  function handleConfirmLost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lostPrompt?.reason.trim()) return;
    const reason = lostPrompt.reason.trim();
    setLostPrompt(null);
    void applyStageOrArchive(
      { action: "update", status: "LOST", lostReason: reason },
      "Lead marked as Lost."
    );
  }

  async function handleAddActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingActivity(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/leads/${lead.id}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: activityType,
          subject: activitySubject,
          description: activityDescription || undefined,
          scheduledAt: scheduledAt || undefined,
          nextFollowUpDate: nextFollowUpDate || undefined,
          markCompleted,
          moveToMeetingScheduled:
            activityType === "MEETING" ? moveToMeetingScheduled : false,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to log activity.",
        });
        return;
      }

      setActivitySubject("");
      setActivityDescription("");
      setScheduledAt("");
      setNextFollowUpDate("");
      setMoveToMeetingScheduled(false);
      await refreshDetail();
      setFeedback({ type: "success", text: "Activity added to timeline." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while logging activity.",
      });
    } finally {
      setSavingActivity(false);
    }
  }

  async function handleToggleActivity(activity: LeadActivityRecord) {
    setTogglingActivityId(activity.id);
    setFeedback(null);

    try {
      const action = activity.completedAt ? "reopen" : "complete";
      const response = await fetch(
        `/api/admin/leads/${lead.id}/activities/${activity.id}`,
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
          text: payload.error ?? "Unable to update activity.",
        });
        return;
      }

      await refreshDetail();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating activity.",
      });
    } finally {
      setTogglingActivityId(null);
    }
  }

  async function handleConfirmConvert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!convertPrompt) return;
    setConverting(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/leads/${lead.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: convertPrompt.companyName,
          contactName: convertPrompt.contactName,
          email: convertPrompt.email,
          phone: convertPrompt.phone,
          industry: convertPrompt.industry || undefined,
          gstNumber: convertPrompt.gstNumber || undefined,
          address: convertPrompt.address || undefined,
          accountManagerId: convertPrompt.accountManagerId || null,
          notes: convertPrompt.notes || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        client?: { id: string; clientCode: string; companyName: string };
      };

      if (!response.ok || !payload.ok || !payload.client) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to convert lead to client.",
        });
        return;
      }

      setConvertPrompt(null);
      await refreshDetail();
      setFeedback({
        type: "success",
        text: `Converted to client ${payload.client.clientCode} (${payload.client.companyName}).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while converting lead.",
      });
    } finally {
      setConverting(false);
    }
  }

  const statusMeta = LEAD_STATUS_META[lead.status];

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/leads"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Leads Pipeline
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {lead.convertedClient ? (
              <Link
                href={`/admin/clients/${lead.convertedClient.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <Building2 className="h-3.5 w-3.5" />
                Converted: {lead.convertedClient.companyName} (
                {lead.convertedClient.clientCode})
              </Link>
            ) : lead.status === "WON" && canConvert && !lead.archivedAt ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setConvertPrompt({
                    companyName: lead.businessName ?? lead.fullName,
                    contactName: lead.fullName,
                    email: lead.email,
                    phone: lead.phone ?? "",
                    industry: "",
                    gstNumber: "",
                    address: "",
                    accountManagerId: lead.assignedToId ?? "",
                    notes: lead.notes ?? "",
                  })
                }
              >
                <Building2 className="mr-1.5 h-3.5 w-3.5" />
                Convert to Client
              </Button>
            ) : null}

            {canUpdate ? (
              <select
                aria-label="Lead pipeline stage"
                value={lead.status}
                disabled={savingStage}
                onChange={(e) =>
                  handleStageSelect(e.target.value as LeadStatusValue)
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none ${statusMeta.badgeClass}`}
              >
                {LEAD_STATUS_VALUES.map((st) => (
                  <option
                    key={st}
                    value={st}
                    className="bg-card text-foreground"
                  >
                    {LEAD_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            ) : (
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            )}

            {canArchive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingStage}
                onClick={() =>
                  void applyStageOrArchive(
                    { action: lead.archivedAt ? "restore" : "archive" },
                    lead.archivedAt ? "Lead restored." : "Lead archived."
                  )
                }
              >
                {lead.archivedAt ? (
                  <>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="mr-1.5 h-3.5 w-3.5" />
                    Archive
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {lead.leadCode}
              </span>
              <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {lead.source}
              </span>
              {lead.archivedAt ? (
                <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-700">
                  Archived
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {lead.fullName}
              {lead.businessName ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · {lead.businessName}
                </span>
              ) : null}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Enquiry received {formatShortDate(lead.enquiryDate)} · Owner:{" "}
              {lead.assignedToName ?? "Unassigned"} · Next Follow-Up:{" "}
              {lead.followUpDate
                ? formatShortDate(lead.followUpDate)
                : "Not scheduled"}
            </p>
          </div>
        </div>
      </div>

      {/* Lost Reason Banner */}
      {lead.status === "LOST" && lead.lostReason ? (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Marked as Lost</p>
            <p className="mt-0.5">{lead.lostReason}</p>
          </div>
        </div>
      ) : null}

      {/* Feedback Banner */}
      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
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

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Lead Profile Form & Proposals */}
        <div className="space-y-6 lg:col-span-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-border bg-card p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Lead Profile &amp; Follow-Up
                </h2>
                <p className="text-xs text-muted-foreground">
                  Update contact context, service fit, owner, and follow-up
                  schedule.
                </p>
              </div>
              {canUpdate ? (
                <Button type="submit" size="sm" disabled={savingProfile}>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {savingProfile ? "Saving..." : "Save Changes"}
                </Button>
              ) : null}
            </div>

            <fieldset disabled={!canUpdate} className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Business / Company
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Phone / WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Preferred Contact
                </label>
                <select
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Not specified</option>
                  {PREFERRED_CONTACT_METHOD_VALUES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Lead Source *
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {catalogs.sources.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Assigned Owner
                </label>
                <select
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Unassigned</option>
                  {catalogs.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Next Follow-Up Date
                </label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Interested Service (Catalog)
                </label>
                <select
                  value={interestedServiceId}
                  onChange={(e) => setInterestedServiceId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">None linked</option>
                  {catalogs.services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Service Requirement Text
                </label>
                <input
                  type="text"
                  value={interestedServiceText}
                  onChange={(e) => setInterestedServiceText(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Estimated Budget (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={estimatedBudget}
                  onChange={(e) => setEstimatedBudget(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Budget Range Label
                </label>
                <input
                  type="text"
                  value={budgetLabel}
                  onChange={(e) => setBudgetLabel(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              {lead.status === "LOST" ? (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-rose-700 dark:text-rose-300">
                    Lost Reason *
                  </label>
                  <input
                    type="text"
                    required
                    value={lostReasonEdit}
                    onChange={(e) => setLostReasonEdit(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Project Description / Scope
                </label>
                <textarea
                  rows={3}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Internal Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </fieldset>
          </form>

          <MeetingsPanel
            initialMeetings={lead.meetings}
            leadId={lead.id}
            leadStatus={lead.status}
            employees={catalogs.employees}
            defaultOrganizerId={lead.assignedToId}
            canManage={canUpdate}
            onMeetingChanged={() => router.refresh()}
          />

          {lead.proposals.length > 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="text-base font-semibold text-foreground">
                Linked Proposals
              </h2>
              <div className="mt-3 divide-y divide-border">
                {lead.proposals.map((prop) => (
                  <Link
                    key={prop.id}
                    href={`/admin/proposals/${prop.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-indigo-600"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {prop.proposalNumber} · {prop.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Valid until {formatShortDate(prop.validUntil)} ·{" "}
                        {prop.status}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-foreground">
                      {formatINR(prop.totalAmount)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Log Activity & Activity Timeline */}
        <div className="space-y-6 lg:col-span-6">
          {canUpdate ? (
            <form
              onSubmit={handleAddActivity}
              className="rounded-2xl border border-border bg-card p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Log Activity or Schedule Meeting
                </h2>
                <p className="text-xs text-muted-foreground">
                  Keep a chronological record of calls, emails, notes, and
                  scheduled meetings.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {LEAD_ACTIVITY_TYPE_VALUES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setActivityType(type);
                      setMarkCompleted(type !== "MEETING");
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      activityType === type
                        ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  value={activitySubject}
                  onChange={(e) => setActivitySubject(e.target.value)}
                  placeholder={
                    activityType === "MEETING"
                      ? "e.g. Discovery call with founder"
                      : "e.g. Sent introductory deck & pricing overview"
                  }
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Summary / Discussion Notes
                </label>
                <textarea
                  rows={2}
                  value={activityDescription}
                  onChange={(e) => setActivityDescription(e.target.value)}
                  placeholder="Key takeaways, objections, or next steps..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Scheduled Date &amp; Time{" "}
                    {activityType === "MEETING" ? "(Meeting)" : "(Optional)"}
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Update Next Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-col gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={markCompleted}
                      onChange={(e) => setMarkCompleted(e.target.checked)}
                      className="rounded border-input"
                    />
                    <span>Mark activity completed immediately</span>
                  </label>

                  {activityType === "MEETING" &&
                  lead.status !== "MEETING_SCHEDULED" &&
                  lead.status !== "WON" &&
                  lead.status !== "LOST" ? (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300">
                      <input
                        type="checkbox"
                        checked={moveToMeetingScheduled}
                        onChange={(e) =>
                          setMoveToMeetingScheduled(e.target.checked)
                        }
                        className="rounded border-input"
                      />
                      <span>Move pipeline stage to Meeting Scheduled</span>
                    </label>
                  ) : null}
                </div>

                <Button type="submit" size="sm" disabled={savingActivity}>
                  {savingActivity ? "Logging..." : "Add to Timeline"}
                </Button>
              </div>
            </form>
          ) : null}

          {/* Activity Timeline */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold text-foreground">
                Activity Timeline ({lead.activities.length})
              </h2>
            </div>

            {lead.activities.length > 0 ? (
              <div className="mt-4 space-y-4">
                {lead.activities.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex gap-3 rounded-xl border border-border/80 bg-background/60 p-3.5"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-card">
                      <ActivityIcon type={activity.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">
                          {activity.subject}
                        </p>
                        <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {activity.type.replaceAll("_", " ")}
                        </span>
                      </div>

                      {activity.description ? (
                        <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                          {activity.description}
                        </p>
                      ) : null}

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-3">
                          <span>
                            {activity.createdByUserName ?? "System"} ·{" "}
                            {formatDateTimeDisplay(activity.createdAt)}
                          </span>
                          {activity.scheduledAt ? (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Scheduled:{" "}
                              {formatDateTimeDisplay(activity.scheduledAt)}
                            </span>
                          ) : null}
                        </div>

                        {canUpdate &&
                        (activity.scheduledAt ||
                          activity.type === "MEETING") ? (
                          <button
                            type="button"
                            disabled={togglingActivityId === activity.id}
                            onClick={() => void handleToggleActivity(activity)}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                              activity.completedAt
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-border bg-card text-foreground hover:bg-muted"
                            }`}
                          >
                            {activity.completedAt
                              ? "Completed (Reopen)"
                              : "Mark Done"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                No activities logged yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Convert Lead to Client Modal */}
      {convertPrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="convert-client-title"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2
                  id="convert-client-title"
                  className="text-base font-semibold text-foreground"
                >
                  Convert Lead to Client
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Creates an active Client profile linked to{" "}
                  <strong>{lead.leadCode}</strong> and marks this lead as Won.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertPrompt(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmConvert} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={convertPrompt.companyName}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, companyName: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Primary Contact *
                  </label>
                  <input
                    type="text"
                    required
                    value={convertPrompt.contactName}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, contactName: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={convertPrompt.email}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, email: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={convertPrompt.phone}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, phone: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={convertPrompt.industry}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, industry: e.target.value } : null
                      )
                    }
                    placeholder="e.g. Healthcare, SaaS, Retail"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    GST Number
                  </label>
                  <input
                    type="text"
                    value={convertPrompt.gstNumber}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, gstNumber: e.target.value } : null
                      )
                    }
                    placeholder="Optional GSTIN"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Account Manager
                  </label>
                  <select
                    value={convertPrompt.accountManagerId}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, accountManagerId: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Unassigned</option>
                    {catalogs.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Billing Address
                  </label>
                  <input
                    type="text"
                    value={convertPrompt.address}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, address: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConvertPrompt(null)}
                  disabled={converting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={converting}>
                  {converting ? "Converting..." : "Convert & Activate Client"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Lost Reason Modal */}
      {lostPrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-lost-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="detail-lost-title"
                  className="text-base font-semibold text-foreground"
                >
                  Mark Lead as Lost
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Provide the reason for marking{" "}
                  <strong>{lead.fullName}</strong> as Lost.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLostPrompt(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmLost} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Lost Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={lostPrompt.reason}
                  onChange={(e) => setLostPrompt({ reason: e.target.value })}
                  placeholder="e.g. Budget mismatch, project cancelled, selected another vendor..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLostPrompt(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={!lostPrompt.reason.trim()}
                >
                  Confirm Lost
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
