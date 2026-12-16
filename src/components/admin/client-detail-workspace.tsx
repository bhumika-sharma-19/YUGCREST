"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  CreditCard,
  FileSignature,
  FileText,
  FolderKanban,
  FolderOpen,
  Layers,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  UserPlus,
} from "lucide-react";
import { ClientOnboardingPanel } from "@/components/admin/client-onboarding-panel";
import { MeetingsPanel } from "@/components/admin/meetings-panel";

const ClientAssignServiceModal = dynamic(() =>
  import("@/components/admin/client-assign-service-modal").then(
    (m) => m.ClientAssignServiceModal
  )
);
import { Button } from "@/components/ui/button";
import {
  CLIENT_SERVICE_STATUS_VALUES,
  CLIENT_STATUS_META,
  CLIENT_STATUS_VALUES,
  SERVICE_CATEGORY_LABELS,
  type ClientServiceStatusValue,
  type ClientStatusValue,
} from "@/lib/clients/schema";
import type {
  ClientCatalogData,
  ClientDetailRecord,
  ServiceCatalogOption,
} from "@/lib/clients/service";
import { formatINR, formatShortDate } from "@/lib/format";

interface ClientDetailWorkspaceProps {
  initialClient: ClientDetailRecord;
  catalogs: ClientCatalogData;
  serviceCatalog: ServiceCatalogOption[];
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function formatDateInput(iso: string): string {
  return iso.slice(0, 10);
}

export function ClientDetailWorkspace({
  initialClient,
  catalogs,
  serviceCatalog,
  canUpdate,
  canArchive,
}: ClientDetailWorkspaceProps) {
  const router = useRouter();
  const [client, setClient] = useState<ClientDetailRecord>(initialClient);

  // Editable Profile State
  const [companyName, setCompanyName] = useState(initialClient.companyName);
  const [contactName, setContactName] = useState(initialClient.contactName);
  const [email, setEmail] = useState(initialClient.email);
  const [phone, setPhone] = useState(initialClient.phone ?? "");
  const [industry, setIndustry] = useState(initialClient.industry ?? "");
  const [gstNumber, setGstNumber] = useState(initialClient.gstNumber ?? "");
  const [address, setAddress] = useState(initialClient.address ?? "");
  const [accountManagerId, setAccountManagerId] = useState(
    initialClient.accountManagerId ?? ""
  );
  const [startDate, setStartDate] = useState(
    formatDateInput(initialClient.startDate)
  );
  const [notes, setNotes] = useState(initialClient.notes ?? "");

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [updatingAssignmentId, setUpdatingAssignmentId] = useState<
    string | null
  >(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [activeTab, setActiveTab] = useState<
    | "overview"
    | "onboarding"
    | "services"
    | "commercial"
    | "delivery"
    | "finance"
    | "meetings_docs"
    | "activity"
  >("overview");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function refreshClient() {
    const response = await fetch(`/api/admin/clients/${client.id}`);
    const payload = (await response.json()) as {
      ok: boolean;
      client?: ClientDetailRecord;
    };
    if (response.ok && payload.ok && payload.client) {
      setClient(payload.client);
      setGstNumber(payload.client.gstNumber ?? "");
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          companyName,
          contactName,
          email,
          phone: phone || null,
          industry: industry || null,
          gstNumber: gstNumber || null,
          address: address || null,
          accountManagerId: accountManagerId || null,
          startDate,
          notes: notes || null,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save client changes.",
        });
        return;
      }

      await refreshClient();
      setFeedback({ type: "success", text: "Client profile updated." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while saving client profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function patchClientAction(
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setSavingAction(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/clients/${client.id}`, {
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
          text: payload.error ?? "Unable to update client.",
        });
        return;
      }

      await refreshClient();
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating client.",
      });
    } finally {
      setSavingAction(false);
    }
  }

  async function handleUpdateAssignmentStatus(
    assignmentId: string,
    status: ClientServiceStatusValue
  ) {
    setUpdatingAssignmentId(assignmentId);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/clients/${client.id}/services/${assignmentId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update service status.",
        });
        return;
      }

      await refreshClient();
      setFeedback({ type: "success", text: "Service status updated." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating service status.",
      });
    } finally {
      setUpdatingAssignmentId(null);
    }
  }

  const statusMeta = CLIENT_STATUS_META[client.status];
  const activeServicesCount = client.clientServices.filter(
    (cs) => cs.status === "ACTIVE"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/clients"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Client Directory
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {client.sourceLead ? (
              <Link
                href={`/admin/leads/${client.sourceLead.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Source Lead: {client.sourceLead.leadCode}
              </Link>
            ) : null}

            {canUpdate ? (
              <select
                aria-label="Client status"
                value={client.status}
                disabled={savingAction}
                onChange={(e) =>
                  void patchClientAction(
                    {
                      action: "update",
                      status: e.target.value as ClientStatusValue,
                    },
                    "Client status updated."
                  )
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none ${statusMeta.badgeClass}`}
              >
                {CLIENT_STATUS_VALUES.map((st) => (
                  <option
                    key={st}
                    value={st}
                    className="bg-card text-foreground"
                  >
                    {CLIENT_STATUS_META[st].label}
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
                disabled={savingAction}
                onClick={() =>
                  void patchClientAction(
                    { action: client.archivedAt ? "restore" : "archive" },
                    client.archivedAt ? "Client restored." : "Client archived."
                  )
                }
              >
                {client.archivedAt ? (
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

        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
              {client.clientCode}
            </span>
            {client.industry ? (
              <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {client.industry}
              </span>
            ) : null}
            {client.gstNumber ? (
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                GST: {client.gstNumber}
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {client.companyName}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Primary Contact: {client.contactName} ({client.email}) · Onboarded{" "}
            {formatShortDate(client.startDate)} · Account Manager:{" "}
            {client.accountManagerName ?? "Unassigned"}
          </p>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <p className="text-xs text-muted-foreground">Active Services</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {activeServicesCount}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                / {client.clientServices.length} total
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <p className="text-xs text-muted-foreground">Projects</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {client.counts.projects}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <p className="text-xs text-muted-foreground">Proposals</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {client.counts.proposals}
            </p>
          </div>
          {client.visibility.finance ? (
            <div className="rounded-xl border border-border bg-background/60 p-3.5">
              <p className="text-xs text-muted-foreground">
                Outstanding Balance
              </p>
              <p className="mt-1 text-xl font-semibold text-amber-700 dark:text-amber-300">
                {formatINR(client.billingTotals.outstandingBalance)}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-background/60 p-3.5">
              <p className="text-xs text-muted-foreground">Invoices Logged</p>
              <p className="mt-1 text-xl font-semibold text-foreground">
                {client.counts.invoices}
              </p>
            </div>
          )}
        </div>
      </div>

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

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            { key: "overview", label: "Overview" },
            {
              key: "onboarding",
              label: `Onboarding (${client.onboarding?.progressPercent ?? 0}%)`,
            },
            {
              key: "services",
              label: `Services (${client.clientServices.length})`,
            },
            {
              key: "commercial",
              label: `Proposals & Contracts (${client.proposals.length + client.contracts.length})`,
            },
            {
              key: "delivery",
              label: `Projects & Tasks (${client.projects.length})`,
            },
            ...(client.visibility.finance
              ? [
                  {
                    key: "finance" as const,
                    label: `Finance (${client.invoices.length})`,
                  },
                ]
              : []),
            {
              key: "meetings_docs",
              label: `Meetings & Docs (${client.meetings.length + client.documents.length})`,
            },
            {
              key: "activity",
              label: `Activity (${client.activityTimeline.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.key
                ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Onboarding Tab */}
      {activeTab === "onboarding" ? (
        <ClientOnboardingPanel
          clientId={client.id}
          initialOnboarding={client.onboarding}
          canUpdate={canUpdate && !client.archivedAt}
          canOverride={client.canOverrideOnboarding && !client.archivedAt}
          onUpdated={() => void refreshClient()}
        />
      ) : null}

      {/* Main 2-Column Workspace (Overview & Filtered Tabs) */}
      {activeTab !== "onboarding" ? (
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Client Profile & Source Lead */}
        {activeTab === "overview" ? (
        <div className="space-y-6 lg:col-span-5">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-2xl border border-border bg-card p-6"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Business &amp; GST Profile
                </h2>
                <p className="text-xs text-muted-foreground">
                  Edit contact details, billing address, GSTIN, and manager.
                </p>
              </div>
              {canUpdate ? (
                <Button type="submit" size="sm" disabled={savingProfile}>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {savingProfile ? "Saving..." : "Save"}
                </Button>
              ) : null}
            </div>

            <fieldset disabled={!canUpdate} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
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
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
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
                  Industry
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  GST Number
                </label>
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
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

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Account Manager
                </label>
                <select
                  value={accountManagerId}
                  onChange={(e) => setAccountManagerId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Unassigned</option>
                  {catalogs.accountManagers.map((emp) => (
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
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Account Notes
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

          {client.onboarding ? (
            <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-sm font-semibold text-foreground">
                    Onboarding Readiness
                  </h2>
                </div>
                <span className="text-xs font-semibold text-indigo-600">
                  {client.onboarding.progressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${client.onboarding.progressPercent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Status: {client.onboarding.status.replaceAll("_", " ")} ·{" "}
                {client.onboarding.completedRequiredItems}/
                {client.onboarding.requiredItems} required steps complete.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setActiveTab("onboarding")}
              >
                Open Onboarding Checklist →
              </Button>
            </div>
          ) : null}

          {client.sourceLead ? (
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="text-sm font-semibold text-foreground">
                Lead Origin
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Originated via <strong>{client.sourceLead.source}</strong> on{" "}
                {formatShortDate(client.sourceLead.enquiryDate)} (
                {client.sourceLead.fullName}).
              </p>
              <Link
                href={`/admin/leads/${client.sourceLead.id}`}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Open lead timeline ({client.sourceLead.leadCode}) →
              </Link>
            </div>
          ) : null}
        </div>
        ) : null}

        {/* Right Column: Service Assignments, Projects, Proposals/Contracts, Finance, Meetings, Activity */}
        <div
          className={`space-y-6 ${
            activeTab === "overview" ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          {/* Service Assignments */}
          {activeTab === "overview" || activeTab === "services" ? (
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-600" />
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Service Category Assignments ({client.clientServices.length}
                    )
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Active retainers, consulting scopes, and development builds.
                  </p>
                </div>
              </div>
              {canUpdate && !client.archivedAt ? (
                <Button size="sm" onClick={() => setShowAssignModal(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Assign Service
                </Button>
              ) : null}
            </div>

            {client.clientServices.length > 0 ? (
              <div className="mt-4 space-y-3">
                {client.clientServices.map((cs) => {
                  const netValue =
                    cs.negotiatedPrice - cs.discountAmount + cs.additionalCharge;
                  const categoryLabel =
                    SERVICE_CATEGORY_LABELS[cs.serviceCategory] ??
                    cs.serviceCategory;

                  return (
                    <div
                      key={cs.id}
                      className="rounded-xl border border-border bg-background/60 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                              {categoryLabel}
                            </span>
                            <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {cs.billingType.replaceAll("_", " ")} ·{" "}
                              {cs.billingFrequency.replaceAll("_", " ")}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm font-semibold text-foreground">
                            {cs.customName ?? cs.serviceName}
                            {cs.packageName ? (
                              <span className="font-normal text-muted-foreground">
                                {" "}
                                ({cs.packageName})
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Start {formatShortDate(cs.startDate)}
                            {cs.endDate
                              ? ` · End ${formatShortDate(cs.endDate)}`
                              : ""}
                          </p>
                          {cs.notes ? (
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              {cs.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {formatINR(netValue)}
                          </span>
                          {canUpdate ? (
                            <select
                              aria-label={`Service status for ${cs.serviceName}`}
                              value={cs.status}
                              disabled={updatingAssignmentId === cs.id}
                              onChange={(e) =>
                                void handleUpdateAssignmentStatus(
                                  cs.id,
                                  e.target.value as ClientServiceStatusValue
                                )
                              }
                              className="rounded-md border border-input bg-card px-2 py-1 text-xs font-medium text-foreground focus-visible:outline-none"
                            >
                              {CLIENT_SERVICE_STATUS_VALUES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium">
                              {cs.status}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                No services assigned yet. Use &ldquo;Assign Service&rdquo; to
                link Digital Marketing, Business Management, or Development
                packages.
              </p>
            )}
          </section>
          ) : null}

          {/* Projects & Tasks Summary */}
          {(activeTab === "overview" || activeTab === "delivery") &&
          client.visibility.projects ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <FolderKanban className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Delivery Projects ({client.projects.length})
                </h2>
              </div>
              {client.projects.length > 0 ? (
                <div className="divide-y divide-border">
                  {client.projects.map((proj) => (
                    <Link
                      key={proj.id}
                      href={`/admin/projects/${proj.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-indigo-600"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {proj.projectCode} · {proj.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {proj.status.replaceAll("_", " ")} · Lead:{" "}
                          {proj.managerName ?? "Unassigned"} · Due{" "}
                          {formatShortDate(proj.dueDate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-indigo-600">
                        {proj.progressPercent}%
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No delivery projects created for this client yet.
                </p>
              )}

              {activeTab === "delivery" && client.visibility.tasks ? (
                <div className="border-t border-border pt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <CheckSquare className="h-3.5 w-3.5" />
                    Recent Tasks ({client.tasks.length})
                  </p>
                  {client.tasks.length > 0 ? (
                    <div className="divide-y divide-border">
                      {client.tasks.map((task) => (
                        <Link
                          key={task.id}
                          href={`/admin/tasks?taskId=${task.id}`}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 hover:text-indigo-600"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {task.projectName ?? "Project"} ·{" "}
                              {task.assigneeName ?? "Unassigned"}
                              {task.dueDate
                                ? ` · Due ${formatShortDate(task.dueDate)}`
                                : ""}
                            </p>
                          </div>
                          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium">
                            {task.status.replaceAll("_", " ")}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No project tasks created yet.
                    </p>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Proposals & Contracts */}
          {(activeTab === "overview" || activeTab === "commercial") &&
          (client.visibility.proposals || client.visibility.contracts) ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <FileText className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Proposals &amp; Contracts
                </h2>
              </div>

              {client.visibility.proposals ? (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Proposals ({client.proposals.length})
                  </p>
                  {client.proposals.length > 0 ? (
                    <div className="divide-y divide-border">
                      {client.proposals.map((prop) => (
                        <Link
                          key={prop.id}
                          href={`/admin/proposals/${prop.id}`}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 hover:text-indigo-600"
                        >
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {prop.proposalNumber} · {prop.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {prop.status} · Valid until{" "}
                              {formatShortDate(prop.validUntil)}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-foreground">
                            {formatINR(prop.totalAmount)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No proposals linked yet.
                    </p>
                  )}
                </div>
              ) : null}

              {client.visibility.contracts ? (
                <div className="pt-2">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <FileSignature className="h-3.5 w-3.5" />
                    Contracts ({client.contracts.length})
                  </p>
                  {client.contracts.length > 0 ? (
                    <div className="divide-y divide-border">
                      {client.contracts.map((contract) => (
                        <Link
                          key={contract.id}
                          href={`/admin/contracts/${contract.id}`}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 hover:text-indigo-600"
                        >
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {contract.contractNumber} · {contract.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {contract.status} ·{" "}
                              {formatShortDate(contract.startDate)}
                              {contract.endDate
                                ? ` – ${formatShortDate(contract.endDate)}`
                                : ""}
                            </p>
                          </div>
                          {contract.totalValue !== null ? (
                            <span className="text-xs font-semibold text-foreground">
                              {formatINR(contract.totalValue)}
                            </span>
                          ) : null}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No contracts linked yet.
                    </p>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Finance Invoices & Payments Summary (Restricted) */}
          {(activeTab === "overview" || activeTab === "finance") &&
          client.visibility.finance ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-base font-semibold text-foreground">
                    Billing &amp; Invoices ({client.invoices.length})
                  </h2>
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  <span className="text-muted-foreground">
                    Billed:{" "}
                    <strong className="text-foreground">
                      {formatINR(client.billingTotals.totalBilled)}
                    </strong>
                  </span>
                  <span className="text-muted-foreground">
                    Paid:{" "}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {formatINR(client.billingTotals.totalPaid)}
                    </strong>
                  </span>
                </div>
              </div>

              {client.invoices.length > 0 ? (
                <div className="divide-y divide-border">
                  {client.invoices.map((inv) => (
                    <Link
                      key={inv.id}
                      href={`/admin/invoices/${inv.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-indigo-600"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {inv.invoiceNumber} · {inv.status}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Issued {formatShortDate(inv.invoiceDate)} · Due{" "}
                          {formatShortDate(inv.dueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold text-foreground">
                          {formatINR(inv.totalAmount)}
                        </p>
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          Due: {formatINR(inv.balanceDue)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No invoices issued for this client yet.
                </p>
              )}

              {activeTab === "finance" ? (
                <div className="border-t border-border pt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <CreditCard className="h-3.5 w-3.5" />
                    Payment History ({client.payments.length})
                  </p>
                  {client.payments.length > 0 ? (
                    <div className="divide-y divide-border">
                      {client.payments.map((pay) => (
                        <div
                          key={pay.id}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                        >
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {pay.paymentNumber} · {pay.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatShortDate(pay.paymentDate)} ·{" "}
                              {pay.paymentMethod.replaceAll("_", " ")}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            {formatINR(pay.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No payments recorded yet.
                    </p>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Meetings & Documents Tab */}
          {activeTab === "meetings_docs" ? (
            <div className="space-y-6">
              <MeetingsPanel
                initialMeetings={client.meetings}
                clientId={client.id}
                employees={catalogs.accountManagers}
                defaultOrganizerId={client.accountManagerId}
                canManage={canUpdate && !client.archivedAt}
                onMeetingChanged={() => void refreshClient()}
              />

              <section className="rounded-2xl border border-border bg-card p-6 space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-4 w-4 text-indigo-600" />
                    <h2 className="text-base font-semibold text-foreground">
                      Client Documents ({client.documents.length})
                    </h2>
                  </div>
                  <Link
                    href="/admin/documents"
                    className="text-xs font-medium text-indigo-600 hover:underline"
                  >
                    Open Vault →
                  </Link>
                </div>
                {client.documents.length > 0 ? (
                  <div className="divide-y divide-border">
                    {client.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-xs font-medium text-foreground">
                            {doc.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {doc.category} · {doc.fileName} ·{" "}
                            {formatShortDate(doc.createdAt)}
                          </p>
                        </div>
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-indigo-600 hover:underline"
                        >
                          Open
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No documents linked to this client yet.
                  </p>
                )}
              </section>
            </div>
          ) : null}

          {/* Unified Activity Timeline Tab */}
          {activeTab === "activity" ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Activity className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Unified Client Activity Timeline ({client.activityTimeline.length})
                </h2>
              </div>

              {client.activityTimeline.length > 0 ? (
                <div className="divide-y divide-border">
                  {client.activityTimeline.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">
                          {entry.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {entry.actorName}
                          {entry.description ? ` · ${entry.description}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatShortDate(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No timeline events recorded yet.
                </p>
              )}
            </section>
          ) : null}
        </div>
      </div>
      ) : null}

      <ClientAssignServiceModal
        open={showAssignModal}
        clientId={client.id}
        companyName={client.companyName}
        services={serviceCatalog}
        onClose={() => setShowAssignModal(false)}
        onAssigned={() => {
          setFeedback({
            type: "success",
            text: "Service assigned to client.",
          });
          void refreshClient();
          router.refresh();
        }}
      />
    </div>
  );
}
