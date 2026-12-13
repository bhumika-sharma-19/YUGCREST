"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Plus,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import {
  MEETING_METHOD_LABELS,
  MEETING_METHOD_VALUES,
  MEETING_STATUS_META,
  type MeetingMethodValue,
} from "@/lib/meetings/schema";
import type { MeetingRecord } from "@/lib/meetings/service";
import { LEAD_STATUS_META, LEAD_STATUS_VALUES, type LeadStatusValue } from "@/lib/leads/schema";

interface MeetingsPanelProps {
  initialMeetings: MeetingRecord[];
  leadId?: string;
  leadStatus?: LeadStatusValue;
  clientId?: string;
  employees: Array<{ id: string; fullName: string; designation?: string }>;
  defaultOrganizerId?: string | null;
  canManage: boolean;
  onMeetingChanged?: () => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function MeetingsPanel({
  initialMeetings,
  leadId,
  leadStatus,
  clientId,
  employees,
  defaultOrganizerId,
  canManage,
  onMeetingChanged,
}: MeetingsPanelProps) {
  const router = useRouter();
  const [meetings, setMeetings] = useState<MeetingRecord[]>(initialMeetings);
  const [showSchedule, setShowSchedule] = useState(false);
  const [completingMeeting, setCompletingMeeting] =
    useState<MeetingRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Schedule form state
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [meetingMethod, setMeetingMethod] =
    useState<MeetingMethodValue>("GOOGLE_MEET");
  const [meetingLink, setMeetingLink] = useState("");
  const [organizerId, setOrganizerId] = useState(defaultOrganizerId ?? "");
  const [participantsText, setParticipantsText] = useState("");
  const [agenda, setAgenda] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  // Complete / outcome state
  const [notes, setNotes] = useState("");
  const [decisions, setDecisions] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [outcomeFollowUp, setOutcomeFollowUp] = useState("");
  const [nextLeadStatus, setNextLeadStatus] = useState<LeadStatusValue | "">(
    ""
  );
  const [createFollowUpTask, setCreateFollowUpTask] = useState(false);

  async function handleSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const participants = participantsText
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);

      const response = await fetch("/api/admin/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          leadId,
          clientId,
          organizerId: organizerId || undefined,
          meetingMethod,
          meetingLink: meetingLink || undefined,
          scheduledAt,
          durationMinutes: Number(durationMinutes) || 30,
          participants,
          agenda: agenda || undefined,
          followUpDate: followUpDate || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        meeting?: MeetingRecord;
      };

      if (!response.ok || !payload.ok || !payload.meeting) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to schedule meeting.",
        });
        return;
      }

      setMeetings((prev) => [payload.meeting!, ...prev]);
      setShowSchedule(false);
      setTitle("");
      setScheduledAt("");
      setMeetingLink("");
      setParticipantsText("");
      setAgenda("");
      setFollowUpDate("");
      setFeedback({
        type: "success",
        text: `Scheduled '${payload.meeting.title}' and notified organizer.`,
      });
      onMeetingChanged?.();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while scheduling meeting.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!completingMeeting) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/meetings/${completingMeeting.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "complete",
            notes: notes || null,
            decisions: decisions || null,
            nextAction: nextAction || null,
            followUpDate: outcomeFollowUp || null,
            leadStatus: nextLeadStatus || undefined,
            createFollowUpTask,
          }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        meeting?: MeetingRecord;
        followUpTaskId?: string | null;
      };

      if (!response.ok || !payload.ok || !payload.meeting) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to complete meeting.",
        });
        return;
      }

      setMeetings((prev) =>
        prev.map((m) => (m.id === payload.meeting!.id ? payload.meeting! : m))
      );
      setCompletingMeeting(null);
      setNotes("");
      setDecisions("");
      setNextAction("");
      setOutcomeFollowUp("");
      setNextLeadStatus("");
      setCreateFollowUpTask(false);
      setFeedback({
        type: "success",
        text: payload.followUpTaskId
          ? "Meeting completed, notes saved, and follow-up task created."
          : "Meeting completed and notes saved to timeline.",
      });
      onMeetingChanged?.();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while completing meeting.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelMeeting(meeting: MeetingRecord) {
    setSubmitting(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/meetings/${meeting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        meeting?: MeetingRecord;
      };

      if (!response.ok || !payload.ok || !payload.meeting) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to cancel meeting.",
        });
        return;
      }

      setMeetings((prev) =>
        prev.map((m) => (m.id === payload.meeting!.id ? payload.meeting! : m))
      );
      setFeedback({ type: "success", text: "Meeting marked cancelled." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while cancelling meeting.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Meetings &amp; Outcomes ({meetings.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Schedule calls, log decisions, and trigger follow-up tasks.
            </p>
          </div>
        </div>
        {canManage ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowSchedule((v) => !v)}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Schedule Meeting
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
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

      {showSchedule && canManage ? (
        <form
          onSubmit={handleSchedule}
          className="space-y-3 rounded-xl border border-indigo-500/20 bg-muted/20 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Meeting Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Discovery & Scope Alignment Call"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Method
              </label>
              <select
                value={meetingMethod}
                onChange={(e) =>
                  setMeetingMethod(e.target.value as MeetingMethodValue)
                }
                className={INPUT_CLASS}
              >
                {MEETING_METHOD_VALUES.map((m) => (
                  <option key={m} value={m}>
                    {MEETING_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Organizer
              </label>
              <select
                value={organizerId}
                onChange={(e) => setOrganizerId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Auto / Current Assignee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min="10"
                max="480"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Participants (comma-separated)
              </label>
              <input
                type="text"
                value={participantsText}
                onChange={(e) => setParticipantsText(e.target.value)}
                placeholder="Founder, Sales Lead"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Follow-Up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Meeting Link (Optional)
              </label>
              <input
                type="text"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Agenda
              </label>
              <textarea
                rows={2}
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
                placeholder="Goals, technical questions, budget validation..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowSchedule(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Scheduling..." : "Save Meeting"}
            </Button>
          </div>
        </form>
      ) : null}

      {meetings.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No meetings scheduled yet.
        </p>
      ) : (
        <div className="space-y-3">
          {meetings.map((meeting) => {
            const stMeta = MEETING_STATUS_META[meeting.status];
            return (
              <div
                key={meeting.id}
                className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {meeting.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Video className="h-3 w-3" />
                        {MEETING_METHOD_LABELS[meeting.meetingMethod]}
                      </span>
                      <span>· {formatDateTime(meeting.scheduledAt)}</span>
                      <span>· {meeting.durationMinutes}m</span>
                      {meeting.organizerName ? (
                        <span>· {meeting.organizerName}</span>
                      ) : null}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${stMeta.badgeClass}`}
                  >
                    {stMeta.label}
                  </span>
                </div>

                {meeting.agenda ? (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Agenda:</span>{" "}
                    {meeting.agenda}
                  </p>
                ) : null}

                {meeting.notes ? (
                  <p className="text-xs text-foreground">
                    <span className="font-medium">Notes:</span> {meeting.notes}
                  </p>
                ) : null}

                {meeting.decisions || meeting.nextAction ? (
                  <p className="text-xs text-muted-foreground">
                    {meeting.decisions ? `Decisions: ${meeting.decisions}` : ""}
                    {meeting.decisions && meeting.nextAction ? " · " : ""}
                    {meeting.nextAction
                      ? `Next: ${meeting.nextAction}`
                      : ""}
                    {meeting.followUpDate
                      ? ` (Follow-up ${formatShortDate(meeting.followUpDate)})`
                      : ""}
                  </p>
                ) : null}

                {canManage && meeting.status === "SCHEDULED" ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCompletingMeeting(meeting);
                        setNotes(meeting.notes ?? "");
                        setDecisions(meeting.decisions ?? "");
                        setNextAction(meeting.nextAction ?? "");
                        setOutcomeFollowUp(
                          meeting.followUpDate
                            ? meeting.followUpDate.slice(0, 10)
                            : ""
                        );
                        setNextLeadStatus("");
                        setCreateFollowUpTask(false);
                      }}
                    >
                      Complete &amp; Log Notes
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={submitting}
                      onClick={() => void handleCancelMeeting(meeting)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Complete Meeting Modal */}
      {completingMeeting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Complete Meeting: {completingMeeting.title}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Record meeting outcomes, next actions, and optional follow-up task.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompletingMeeting(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Meeting Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key discussion points & client requirements..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Decisions Agreed
                </label>
                <input
                  type="text"
                  value={decisions}
                  onChange={(e) => setDecisions(e.target.value)}
                  placeholder="e.g. Approved 3-month SEO & Website package"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Next Action
                  </label>
                  <input
                    type="text"
                    value={nextAction}
                    onChange={(e) => setNextAction(e.target.value)}
                    placeholder="e.g. Send tailored proposal"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={outcomeFollowUp}
                    onChange={(e) => setOutcomeFollowUp(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {leadId && leadStatus && leadStatus !== "WON" && leadStatus !== "LOST" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Update Lead Stage (Optional)
                  </label>
                  <select
                    value={nextLeadStatus}
                    onChange={(e) =>
                      setNextLeadStatus(e.target.value as LeadStatusValue | "")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Keep current stage</option>
                    {LEAD_STATUS_VALUES.filter(
                      (s) => s !== "LOST" && s !== "WON"
                    ).map((s) => (
                      <option key={s} value={s}>
                        {LEAD_STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={createFollowUpTask}
                  onChange={(e) => setCreateFollowUpTask(e.target.checked)}
                  className="rounded border-input"
                />
                <span>
                  Automatically create a follow-up Task from Next Action
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCompletingMeeting(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Saving..." : "Save & Complete Meeting"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
