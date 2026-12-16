"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  Briefcase,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CATALOG_BILLING_FREQUENCY_VALUES,
  CATALOG_STATUS_META,
  CATALOG_STATUS_VALUES,
  SERVICE_CATEGORY_META,
  type CatalogStatusValue,
} from "@/lib/catalog/schema";
import type { ListPackagesResult, PackageRecord } from "@/lib/catalog/service";
import { formatINR } from "@/lib/format";

interface PackagesWorkspaceProps {
  initialData: ListPackagesResult;
  initialServiceFilter?: string;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

interface PackageFormState {
  mode: "create" | "edit";
  id?: string;
  serviceId: string;
  name: string;
  slug: string;
  price: string;
  billingFrequency:
    | "MONTHLY"
    | "QUARTERLY"
    | "YEARLY"
    | "ONE_TIME"
    | "CUSTOM";
  durationMonths: string;
  durationLabel: string;
  status: CatalogStatusValue;
  description: string;
  deliverablesText: string;
}

export function PackagesWorkspace({
  initialData,
  initialServiceFilter = "",
  canCreate,
  canUpdate,
  canArchive,
}: PackagesWorkspaceProps) {
  const router = useRouter();
  const [packages, setPackages] = useState<PackageRecord[]>(initialData.items);
  const [servicesList, setServicesList] = useState(initialData.services);

  const [search, setSearch] = useState("");
  const [serviceFilter, setServiceFilter] = useState(initialServiceFilter);
  const [frequencyFilter, setFrequencyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formModal, setFormModal] = useState<PackageFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchPackages(overrides?: {
    search?: string;
    serviceId?: string;
    billingFrequency?: string;
    status?: string;
    includeArchived?: boolean;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qService = overrides?.serviceId ?? serviceFilter;
    const qFreq = overrides?.billingFrequency ?? frequencyFilter;
    const qStatus = overrides?.status ?? statusFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qService) params.set("serviceId", qService);
    if (qFreq) params.set("billingFrequency", qFreq);
    if (qStatus) params.set("status", qStatus);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/packages?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListPackagesResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load packages.",
        });
        return;
      }

      setPackages(payload.items);
      if (payload.services) {
        setServicesList(payload.services);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading packages.",
      });
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setModalError(null);
    setFormModal({
      mode: "create",
      serviceId: serviceFilter || servicesList[0]?.id || "",
      name: "",
      slug: "",
      price: "",
      billingFrequency: "MONTHLY",
      durationMonths: "",
      durationLabel: "",
      status: "ACTIVE",
      description: "",
      deliverablesText: "",
    });
  }

  function openEditModal(pkg: PackageRecord) {
    setModalError(null);
    setFormModal({
      mode: "edit",
      id: pkg.id,
      serviceId: pkg.serviceId,
      name: pkg.name,
      slug: pkg.slug,
      price: String(pkg.price),
      billingFrequency: pkg.billingFrequency,
      durationMonths:
        pkg.durationMonths !== null ? String(pkg.durationMonths) : "",
      durationLabel: pkg.durationLabel ?? "",
      status: pkg.status,
      description: pkg.description ?? "",
      deliverablesText: pkg.deliverables.join("\n"),
    });
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formModal) return;
    setSaving(true);
    setModalError(null);
    setFeedback(null);

    try {
      const isCreate = formModal.mode === "create";
      const url = isCreate
        ? "/api/admin/packages"
        : `/api/admin/packages/${formModal.id}`;
      const method = isCreate ? "POST" : "PATCH";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isCreate ? {} : { action: "update" }),
          serviceId: formModal.serviceId,
          name: formModal.name,
          slug: formModal.slug || undefined,
          price: Number(formModal.price || 0),
          billingFrequency: formModal.billingFrequency,
          durationMonths:
            formModal.durationMonths === ""
              ? null
              : Number(formModal.durationMonths),
          durationLabel: formModal.durationLabel.trim() || (isCreate ? undefined : null),
          status: formModal.status,
          description: formModal.description.trim() || (isCreate ? undefined : null),
          deliverables: formModal.deliverablesText,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setModalError(payload.error ?? "Unable to save package.");
        return;
      }

      setFormModal(null);
      setModalError(null);
      await fetchPackages();
      setFeedback({
        type: "success",
        text: isCreate ? "Package created." : "Package updated.",
      });
      router.refresh();
    } catch {
      setModalError("Network error while saving package.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveToggle(pkg: PackageRecord) {
    setSaving(true);
    setFeedback(null);
    const isArchived = pkg.status === "ARCHIVED";

    try {
      const response = await fetch(`/api/admin/packages/${pkg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: isArchived ? "restore" : "archive" }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update package.",
        });
        return;
      }

      await fetchPackages();
      setFeedback({
        type: "success",
        text: isArchived
          ? `Restored '${pkg.name}'.`
          : `Archived '${pkg.name}'.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating package.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Service Packages
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Standardized pricing tiers, billing cadences, and deliverable
            bundles linked to your service lines ({packages.length} shown).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/services"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Briefcase className="h-3.5 w-3.5" />
            Services Catalog
          </Link>
          {canCreate ? (
            <Button onClick={openCreateModal} disabled={servicesList.length === 0}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Package
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchPackages();
        }}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search package name or service..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by parent service"
            value={serviceFilter}
            onChange={(e) => {
              const next = e.target.value;
              setServiceFilter(next);
              void fetchPackages({ serviceId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Services</option>
            {servicesList.map((svc) => (
              <option key={svc.id} value={svc.id}>
                {svc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by billing frequency"
            value={frequencyFilter}
            onChange={(e) => {
              const next = e.target.value;
              setFrequencyFilter(next);
              void fetchPackages({ billingFrequency: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Frequencies</option>
            {CATALOG_BILLING_FREQUENCY_VALUES.map((freq) => (
              <option key={freq} value={freq}>
                {freq.replaceAll("_", " ")}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStatusFilter(next);
              void fetchPackages({ status: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Statuses</option>
            {CATALOG_STATUS_VALUES.map((st) => (
              <option key={st} value={st}>
                {CATALOG_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                const checked = e.target.checked;
                setIncludeArchived(checked);
                void fetchPackages({ includeArchived: checked });
              }}
              className="rounded border-input"
            />
            <span>Show archived packages</span>
          </label>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setServiceFilter("");
                setFrequencyFilter("");
                setStatusFilter("");
                setIncludeArchived(false);
                void fetchPackages({
                  search: "",
                  serviceId: "",
                  billingFrequency: "",
                  status: "",
                  includeArchived: false,
                });
              }}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Filtering..." : "Search"}
            </Button>
          </div>
        </div>
      </form>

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

      {/* Packages Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {packages.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Parent Service</th>
                  <th className="px-4 py-3">Price &amp; Billing</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Deliverables</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {packages.map((pkg) => {
                  const catMeta = SERVICE_CATEGORY_META[pkg.serviceCategory];
                  const stMeta = CATALOG_STATUS_META[pkg.status];

                  return (
                    <tr
                      key={pkg.id}
                      className={`transition hover:bg-muted/30 ${
                        pkg.status === "ARCHIVED" ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{pkg.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          /{pkg.slug} · {pkg.counts.clientServices} clients
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-foreground">
                          {pkg.serviceName}
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${catMeta.badgeClass}`}
                        >
                          {catMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-foreground">
                          {formatINR(pkg.price)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {pkg.billingFrequency.replaceAll("_", " ")}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {pkg.durationLabel ??
                          (pkg.durationMonths
                            ? `${pkg.durationMonths} months`
                            : "Ongoing")}
                      </td>

                      <td className="px-4 py-3">
                        {pkg.deliverables.length > 0 ? (
                          <div className="flex max-w-[240px] flex-wrap gap-1">
                            {pkg.deliverables.slice(0, 3).map((item) => (
                              <span
                                key={item}
                                className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-foreground"
                              >
                                {item}
                              </span>
                            ))}
                            {pkg.deliverables.length > 3 ? (
                              <span className="text-[11px] text-muted-foreground">
                                +{pkg.deliverables.length - 3}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpdate ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(pkg)}
                              className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Edit package"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          {canArchive ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleArchiveToggle(pkg)}
                              className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title={
                                pkg.status === "ARCHIVED"
                                  ? "Restore package"
                                  : "Archive package"
                              }
                            >
                              {pkg.status === "ARCHIVED" ? (
                                <RotateCcw className="h-3.5 w-3.5" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-foreground">
              No packages found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {servicesList.length === 0
                ? "Create at least one service in /admin/services before adding packages."
                : "Create tiered packages (Starter, Growth, Enterprise) under your active services."}
            </p>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  {formModal.mode === "create"
                    ? "Create Package"
                    : "Edit Package"}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Configure package tier pricing, billing frequency, and
                  deliverables.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormModal(null);
                  setModalError(null);
                }}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            ) : null}

            <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Parent Service *
                  </label>
                  <select
                    required
                    value={formModal.serviceId}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, serviceId: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {servicesList.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {svc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Package Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formModal.name}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, name: e.target.value } : null
                      )
                    }
                    placeholder="e.g. Growth Retainer"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Price (INR) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="500"
                    value={formModal.price}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, price: e.target.value } : null
                      )
                    }
                    placeholder="60000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Billing Frequency *
                  </label>
                  <select
                    value={formModal.billingFrequency}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f
                          ? {
                              ...f,
                              billingFrequency: e.target.value as
                                | "MONTHLY"
                                | "QUARTERLY"
                                | "YEARLY"
                                | "ONE_TIME"
                                | "CUSTOM",
                            }
                          : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {CATALOG_BILLING_FREQUENCY_VALUES.map((freq) => (
                      <option key={freq} value={freq}>
                        {freq.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Duration (Months)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={formModal.durationMonths}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, durationMonths: e.target.value } : null
                      )
                    }
                    placeholder="3"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Duration Label
                  </label>
                  <input
                    type="text"
                    value={formModal.durationLabel}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, durationLabel: e.target.value } : null
                      )
                    }
                    placeholder="e.g. 3-Month Minimum"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Status
                  </label>
                  <select
                    value={formModal.status}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f
                          ? {
                              ...f,
                              status: e.target.value as CatalogStatusValue,
                            }
                          : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    {formModal.mode === "edit" ? (
                      <option value="ARCHIVED">Archived</option>
                    ) : null}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={formModal.description}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, description: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Included Deliverables (one per line or comma-separated)
                  </label>
                  <textarea
                    rows={3}
                    value={formModal.deliverablesText}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, deliverablesText: e.target.value } : null
                      )
                    }
                    placeholder={"12 Creatives / Month\nMeta + Google Ads Setup\nBi-weekly Strategy Call"}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormModal(null)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : formModal.mode === "create"
                      ? "Create Package"
                      : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
