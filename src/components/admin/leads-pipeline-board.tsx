"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, CalendarClock, GripVertical, UserCheck } from "lucide-react";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  LEAD_STATUS_META,
  LEAD_STATUS_VALUES,
  type LeadStatusValue,
} from "@/lib/leads/schema";
import type { LeadRecord } from "@/lib/leads/service";

interface LeadsPipelineBoardProps {
  leads: LeadRecord[];
  canUpdate: boolean;
  updatingId: string | null;
  onRequestStageChange: (lead: LeadRecord, nextStatus: LeadStatusValue) => void;
}

export function LeadsPipelineBoard({
  leads,
  canUpdate,
  updatingId,
  onRequestStageChange,
}: LeadsPipelineBoardProps) {
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStatusValue | null>(
    null
  );

  const grouped = new Map<LeadStatusValue, LeadRecord[]>();
  for (const stage of LEAD_STATUS_VALUES) {
    grouped.set(stage, []);
  }
  for (const lead of leads) {
    grouped.get(lead.status)?.push(lead);
  }

  return (
    <div className="overflow-x-auto pb-3">
      <div className="flex min-w-max gap-4">
        {LEAD_STATUS_VALUES.map((stage) => {
          const meta = LEAD_STATUS_META[stage];
          const stageLeads = grouped.get(stage) ?? [];
          const isDropTarget = dragOverStage === stage;

          return (
            <div
              key={stage}
              onDragOver={(e) => {
                if (!canUpdate) return;
                e.preventDefault();
                setDragOverStage(stage);
              }}
              onDragLeave={() => {
                if (dragOverStage === stage) {
                  setDragOverStage(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                if (!canUpdate || !draggingLeadId) return;
                const draggedLead = leads.find((l) => l.id === draggingLeadId);
                setDraggingLeadId(null);
                if (draggedLead && draggedLead.status !== stage) {
                  onRequestStageChange(draggedLead, stage);
                }
              }}
              className={`flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40 transition ${
                isDropTarget
                  ? "border-indigo-500 ring-2 ring-indigo-500/20"
                  : "border-border"
              }`}
            >
              <div className="flex items-center justify-between border-b border-border bg-card/80 px-3.5 py-2.5 rounded-t-xl">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  <span className="text-xs font-semibold text-foreground">
                    {meta.label}
                  </span>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  {stageLeads.length}
                </span>
              </div>

              <div className="flex max-h-[68vh] flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">
                {stageLeads.length > 0 ? (
                  stageLeads.map((lead) => {
                    const isUpdating = updatingId === lead.id;
                    const budgetText =
                      lead.estimatedBudget !== null
                        ? formatINR(lead.estimatedBudget)
                        : lead.budgetLabel;

                    return (
                      <div
                        key={lead.id}
                        draggable={canUpdate && !isUpdating}
                        onDragStart={() => setDraggingLeadId(lead.id)}
                        onDragEnd={() => {
                          setDraggingLeadId(null);
                          setDragOverStage(null);
                        }}
                        className={`rounded-lg border border-border bg-card p-3 shadow-2xs transition hover:border-indigo-300 ${
                          isUpdating ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/admin/leads/${lead.id}`}
                              className="block truncate text-sm font-semibold text-foreground hover:text-indigo-600"
                            >
                              {lead.fullName}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {lead.businessName ?? lead.email}
                            </p>
                          </div>
                          {canUpdate ? (
                            <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-grab text-muted-foreground/70" />
                          ) : null}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-muted-foreground">
                            {lead.leadCode}
                          </span>
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                            {lead.source}
                          </span>
                          {budgetText ? (
                            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                              {budgetText}
                            </span>
                          ) : null}
                        </div>

                        {lead.interestedServiceName ||
                        lead.interestedServiceText ? (
                          <p className="mt-2 truncate text-xs text-foreground/80">
                            {lead.interestedServiceName ??
                              lead.interestedServiceText}
                          </p>
                        ) : null}

                        {lead.convertedClientId ? (
                          <div className="mt-2">
                            <Link
                              href={`/admin/clients/${lead.convertedClientId}`}
                              onClick={(event) => event.stopPropagation()}
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                            >
                              <Building2 className="h-3 w-3" />
                              Client Profile
                            </Link>
                          </div>
                        ) : null}

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 truncate">
                            <UserCheck className="h-3 w-3 shrink-0" />
                            {lead.assignedToName ?? "Unassigned"}
                          </span>
                          {lead.followUpDate ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-amber-700 dark:text-amber-300">
                              <CalendarClock className="h-3 w-3" />
                              {formatShortDate(lead.followUpDate)}
                            </span>
                          ) : null}
                        </div>

                        {canUpdate ? (
                          <div className="mt-2">
                            <select
                              aria-label={`Move ${lead.fullName} stage`}
                              value={lead.status}
                              disabled={isUpdating}
                              onChange={(e) => {
                                const next = e.target.value as LeadStatusValue;
                                if (next !== lead.status) {
                                  onRequestStageChange(lead, next);
                                }
                              }}
                              className="w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground focus-visible:outline-none"
                            >
                              {LEAD_STATUS_VALUES.map((opt) => (
                                <option key={opt} value={opt}>
                                  Move: {LEAD_STATUS_META[opt].label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-[11px] text-muted-foreground">
                    No leads in {meta.shortLabel}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
