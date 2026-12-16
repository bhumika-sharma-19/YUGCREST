"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CATALOG_BILLING_TYPE_VALUES,
  CATALOG_STATUS_META,
  CATALOG_STATUS_VALUES,
  SERVICE_CATEGORY_META,
  SERVICE_CATEGORY_VALUES,
  type CatalogStatusValue,
  type ServiceCategoryValue,
} from "@/lib/catalog/schema";
import type { ListServicesResult, ServiceRecord } from "@/lib/catalog/service";
import { formatINR } from "@/lib/format";

interface ServicesWorkspaceProps {
  initialData: ListServicesResult;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

interface ServiceFormState {
  mode: "create" | "edit";
  id?: string;
  name: string;
  slug: string;
  category: ServiceCategoryValue;
  billingType: "RETAINER" | "ONE_TIME" | "CUSTOM";
  basePrice: string;
  durationLabel: string;
  status: CatalogStatusValue;
  description: string;
  deliverablesText: string;
}

export function ServicesWorkspace({
  initialData,
  canCreate,
  canUpdate,
  canArchive,
}: ServicesWorkspaceProps) {
  const router = useRouter();
  const [services, setServices] = useState<ServiceRecord[]>(initialData.items);
  const [categoryCounts, setCategoryCounts] = useState(
    initialData.categoryCounts
  );

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formModal, setFormModal] = useState<ServiceFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchServices(overrides?: {
    search?: string;
    category?: string;
    status?: string;
    includeArchived?: boolean;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qCategory = overrides?.category ?? categoryFilter;
    const qStatus = overrides?.status ?? statusFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qCategory) params.set("category", qCategory);
    if (qStatus) params.set("status", qStatus);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/services?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListServicesResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load services.",
        });
        return;
      }

      setServices(payload.items);
      if (payload.categoryCounts) {
        setCategoryCounts(payload.categoryCounts);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading services.",
      });
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setModalError(null);
    setFormModal({
      mode: "create",
      name: "",
      slug: "",
      category: "DIGITAL_MARKETING",
      billingType: "RETAINER",
      basePrice: "",
      durationLabel: "",
      status: "ACTIVE",
      description: "",
      deliverablesText: "",
    });
  }

  function openEditModal(svc: ServiceRecord) {
    setModalError(null);
    setFormModal({
      mode: "edit",
      id: svc.id,
      name: svc.name,
      slug: svc.slug,
      category: svc.category,
      billingType: svc.billingType,
      basePrice: svc.basePrice !== null ? String(svc.basePrice) : "",
      durationLabel: svc.durationLabel ?? "",
      status: svc.status,
      description: svc.description ?? "",
      deliverablesText: svc.deliverables.join("\n"),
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
        ? "/api/admin/services"
        : `/api/admin/services/${formModal.id}`;
      const method = isCreate ? "POST" : "PATCH";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isCreate ? {} : { action: "update" }),
          name: formModal.name,
          slug: formModal.slug || undefined,
          category: formModal.category,
          billingType: formModal.billingType,
          basePrice: formModal.basePrice === "" ? null : formModal.basePrice,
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
        setModalError(payload.error ?? "Unable to save service.");
        return;
      }

      setFormModal(null);
      setModalError(null);
      await fetchServices();
      setFeedback({
        type: "success",
        text: isCreate ? "Service added to catalog." : "Service updated.",
      });
      router.refresh();
    } catch {
      setModalError("Network error while saving service.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveToggle(svc: ServiceRecord) {
    setSaving(true);
    setFeedback(null);
    const isArchived = svc.status === "ARCHIVED";

    try {
      const response = await fetch(`/api/admin/services/${svc.id}`, {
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
          text: payload.error ?? "Unable to update service.",
        });
        return;
      }

      await fetchServices();
      setFeedback({
        type: "success",
        text: isArchived
          ? `Restored '${svc.name}'.`
          : `Archived '${svc.name}'.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating service.",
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
            Services Catalog
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage YUGCREST offerings across Digital Marketing, Business
            Management, and Technology &amp; Development ({services.length}{" "}
            shown).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/packages"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Package className="h-3.5 w-3.5" />
            Manage Packages
          </Link>
          {canCreate ? (
            <Button onClick={openCreateModal}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Service
            </Button>
          ) : null}
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setCategoryFilter("");
            void fetchServices({ category: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            categoryFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Categories</span>
          <span className="font-semibold">
            {Object.values(categoryCounts).reduce((a, b) => a + b, 0)}
          </span>
        </button>

        {SERVICE_CATEGORY_VALUES.map((cat) => {
          const meta = SERVICE_CATEGORY_META[cat];
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                const next = active ? "" : cat;
                setCategoryFilter(next);
                void fetchServices({ category: next });
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? meta.badgeClass
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{meta.label}</span>
              <span className="font-semibold">{categoryCounts[cat]}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchServices();
        }}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service name, slug, or description..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStatusFilter(next);
              void fetchServices({ status: next });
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

          <div className="flex items-center justify-end gap-2">
            <label className="mr-auto inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludeArchived(checked);
                  void fetchServices({ includeArchived: checked });
                }}
                className="rounded border-input"
              />
              <span>Archived</span>
            </label>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Loading..." : "Search"}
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

      {/* Services Grid */}
      {services.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((svc) => {
            const catMeta = SERVICE_CATEGORY_META[svc.category];
            const stMeta = CATALOG_STATUS_META[svc.status];
            return (
              <div
                key={svc.id}
                className={`flex flex-col justify-between rounded-2xl border border-border bg-card p-5 ${
                  svc.status === "ARCHIVED" ? "opacity-65" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stMeta.badgeClass}`}
                    >
                      {stMeta.label}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-semibold text-foreground">
                    {svc.name}
                  </h2>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    /{svc.slug} · {svc.billingType.replaceAll("_", " ")}
                    {svc.basePrice !== null
                      ? ` · Base ${formatINR(svc.basePrice)}`
                      : ""}
                  </p>

                  {svc.description ? (
                    <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                      {svc.description}
                    </p>
                  ) : null}

                  {svc.deliverables.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {svc.deliverables.slice(0, 4).map((item) => (
                        <span
                          key={item}
                          className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-foreground"
                        >
                          {item}
                        </span>
                      ))}
                      {svc.deliverables.length > 4 ? (
                        <span className="text-[11px] text-muted-foreground">
                          +{svc.deliverables.length - 4} more
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                  <Link
                    href={`/admin/packages?serviceId=${svc.id}`}
                    className="font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    {svc.counts.packages} packages · {svc.counts.clientServices}{" "}
                    clients
                  </Link>

                  <div className="flex items-center gap-1.5">
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={() => openEditModal(svc)}
                        className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Edit service"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {canArchive ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleArchiveToggle(svc)}
                        className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={
                          svc.status === "ARCHIVED"
                            ? "Restore service"
                            : "Archive service"
                        }
                      >
                        {svc.status === "ARCHIVED" ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <p className="text-sm font-medium text-foreground">
            No services in catalog yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add YUGCREST&apos;s core service lines so packages, proposals, and
            client assignments stay standardized.
          </p>
        </div>
      )}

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
                    ? "Create Service"
                    : "Edit Service"}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Configure service category, billing defaults, and core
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
                    Service Name *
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
                    placeholder="e.g. Performance Marketing & Paid Media"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Category *
                  </label>
                  <select
                    value={formModal.category}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f
                          ? {
                              ...f,
                              category: e.target.value as ServiceCategoryValue,
                            }
                          : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {SERVICE_CATEGORY_VALUES.map((cat) => (
                      <option key={cat} value={cat}>
                        {SERVICE_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Billing Type *
                  </label>
                  <select
                    value={formModal.billingType}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f
                          ? {
                              ...f,
                              billingType: e.target.value as
                                | "RETAINER"
                                | "ONE_TIME"
                                | "CUSTOM",
                            }
                          : null
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {CATALOG_BILLING_TYPE_VALUES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Base Price (INR, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={formModal.basePrice}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, basePrice: e.target.value } : null
                      )
                    }
                    placeholder="45000"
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
                    Standard Duration Label (optional)
                  </label>
                  <input
                    type="text"
                    value={formModal.durationLabel}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, durationLabel: e.target.value } : null
                      )
                    }
                    placeholder="e.g., 4-6 weeks implementation or Monthly ongoing"
                    className={INPUT_CLASS}
                  />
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
                    placeholder="Scope overview for internal teams and proposals..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Standard Deliverables (one per line or comma-separated)
                  </label>
                  <textarea
                    rows={3}
                    value={formModal.deliverablesText}
                    onChange={(e) =>
                      setFormModal((f) =>
                        f ? { ...f, deliverablesText: e.target.value } : null
                      )
                    }
                    placeholder={"Ad Campaign Management\nWeekly ROAS Dashboard\nCreative Testing"}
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
                      ? "Create Service"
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
