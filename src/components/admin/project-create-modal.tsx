"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  PROJECT_STATUS_META,
  PROJECT_STATUS_VALUES,
  type ProjectPriorityValue,
  type ProjectStatusValue,
} from "@/lib/projects/schema";
import type {
  ProjectCatalogData,
  ProjectDetailRecord,
} from "@/lib/projects/service";

interface ProjectCreateModalProps {
  open: boolean;
  catalogs: ProjectCatalogData;
  canSeeBudget: boolean;
  onClose: () => void;
  onCreated: (project: ProjectDetailRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ProjectCreateModal({
  open,
  catalogs,
  canSeeBudget,
  onClose,
  onCreated,
}: ProjectCreateModalProps) {
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState(catalogs.clients[0]?.id ?? "");
  const [clientServiceId, setClientServiceId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [managerId, setManagerId] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [dueDate, setDueDate] = useState("");
  const [budget, setBudget] = useState("");
  const [status, setStatus] = useState<ProjectStatusValue>("IN_PROGRESS");
  const [priority, setPriority] = useState<ProjectPriorityValue>("MEDIUM");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedClient = catalogs.clients.find((c) => c.id === clientId);
  const clientServices = selectedClient?.clientServices ?? [];

  function toggleMember(id: string) {
    setMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          clientId,
          clientServiceId: clientServiceId || undefined,
          serviceId: serviceId || undefined,
          managerId: managerId || undefined,
          memberIds,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
          budget: canSeeBudget && budget !== "" ? Number(budget) : undefined,
          status,
          priority,
          description: description || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        project?: ProjectDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.project) {
        setError(payload.error ?? "Unable to create project.");
        return;
      }

      onCreated(payload.project);
      onClose();
    } catch {
      setError("Network error while creating project.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="create-project-title"
              className="text-lg font-semibold text-foreground"
            >
              Create Delivery Project
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Launch a client project, assign a manager and delivery team, and
              set target timelines.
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q1 Ecommerce Funnel & Next.js Storefront"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client *
              </label>
              <select
                required
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setClientServiceId("");
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select Client...</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.clientCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client Service Engagement (Optional)
              </label>
              <select
                value={clientServiceId}
                disabled={clientServices.length === 0}
                onChange={(e) => {
                  const id = e.target.value;
                  setClientServiceId(id);
                  const found = clientServices.find((cs) => cs.id === id);
                  if (found) setServiceId(found.serviceId);
                }}
                className={INPUT_CLASS}
              >
                <option value="">None / General project</option>
                {clientServices.map((cs) => (
                  <option key={cs.id} value={cs.id}>
                    {cs.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Service Line (Optional)
              </label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Service...</option>
                {catalogs.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Manager
              </label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Unassigned</option>
                {catalogs.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.designation})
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
                  setStatus(e.target.value as ProjectStatusValue)
                }
                className={INPUT_CLASS}
              >
                {PROJECT_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {PROJECT_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as ProjectPriorityValue)
                }
                className={INPUT_CLASS}
              >
                {PROJECT_PRIORITY_VALUES.map((pr) => (
                  <option key={pr} value={pr}>
                    {PRIORITY_META[pr].label}
                  </option>
                ))}
              </select>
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
                Target Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {canSeeBudget ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Delivery Budget (INR, optional)
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="100000"
                  className={INPUT_CLASS}
                />
              </div>
            ) : null}
          </div>

          {catalogs.employees.length > 0 ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Assign Team Members ({memberIds.length} selected)
              </label>
              <div className="grid max-h-36 gap-2 overflow-y-auto rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-2">
                {catalogs.employees.map((emp) => (
                  <label
                    key={emp.id}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={memberIds.includes(emp.id)}
                      onChange={() => toggleMember(emp.id)}
                      className="rounded border-input"
                    />
                    <span className="truncate">
                      {emp.fullName}{" "}
                      <span className="text-muted-foreground">
                        ({emp.designation})
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Project Brief / Scope Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deliverables, repository links, or stakeholder context..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || catalogs.clients.length === 0}
            >
              {submitting ? "Creating..." : "Create Project"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
