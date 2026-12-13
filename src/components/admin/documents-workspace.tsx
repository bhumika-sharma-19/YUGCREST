"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DOCUMENT_CATEGORY_META,
  DOCUMENT_CATEGORY_VALUES,
  type DocumentCategoryValue,
} from "@/lib/documents/schema";
import type {
  DocumentCatalogData,
  DocumentRecord,
  ListDocumentsResult,
} from "@/lib/documents/service";
import { formatShortDate } from "@/lib/format";

interface DocumentsWorkspaceProps {
  initialData: ListDocumentsResult;
  catalogs: DocumentCatalogData;
  canCreate: boolean;
  canManageAll: boolean;
  currentUserId: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

function RegisterDocumentModal({
  catalogs,
  onClose,
  onCreated,
}: {
  catalogs: DocumentCatalogData;
  onClose: () => void;
  onCreated: (doc: DocumentRecord) => void;
}) {
  const [title, setTitle] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [category, setCategory] = useState<DocumentCategoryValue>("CLIENT");
  const [mimeType, setMimeType] = useState("application/pdf");
  const [sizeBytes, setSizeBytes] = useState("");
  const [clientId, setClientId] = useState("");
  const [contractId, setContractId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientProjects = useMemo(
    () =>
      clientId
        ? catalogs.projects.filter((p) => p.clientId === clientId)
        : catalogs.projects,
    [catalogs.projects, clientId]
  );

  const clientContracts = useMemo(
    () =>
      clientId
        ? catalogs.contracts.filter((c) => c.clientId === clientId)
        : catalogs.contracts,
    [catalogs.contracts, clientId]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          fileName,
          fileUrl,
          category,
          mimeType: mimeType.trim() || undefined,
          sizeBytes: sizeBytes !== "" ? Number(sizeBytes) : undefined,
          clientId: clientId || undefined,
          contractId: contractId || undefined,
          projectId: projectId || undefined,
          taskId: taskId || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        document?: DocumentRecord;
      };
      if (!response.ok || !payload.ok || !payload.document) {
        setError(payload.error ?? "Unable to register document.");
        return;
      }

      onCreated(payload.document);
    } catch {
      setError("Network error while registering document.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Register document"
    >
      <div className="my-4 w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <FolderOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Register Vault Document
              </h2>
              <p className="text-xs text-muted-foreground">
                Link contracts, signed PDFs, brand assets, or reports to clients
                and projects.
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
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Document Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Signed MSA Q4 2026"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as DocumentCategoryValue)
                }
                className={INPUT_CLASS}
              >
                {DOCUMENT_CATEGORY_VALUES.map((cat) => (
                  <option key={cat} value={cat}>
                    {DOCUMENT_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                File Name *
              </label>
              <input
                type="text"
                required
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="e.g. client-msa-signed.pdf"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                MIME Type (Optional)
              </label>
              <input
                type="text"
                value={mimeType}
                onChange={(e) => setMimeType(e.target.value)}
                placeholder="application/pdf"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                File URL (Drive / S3 / Figma / Portal) *
              </label>
              <input
                type="url"
                required
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client (Optional)
              </label>
              <select
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setContractId("");
                  setProjectId("");
                }}
                className={INPUT_CLASS}
              >
                <option value="">Internal / Unassigned</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientCode} — {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Linked Contract (Optional)
              </label>
              <select
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {clientContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractNumber} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Linked Project (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {clientProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Size in Bytes (Optional)
              </label>
              <input
                type="number"
                min="0"
                value={sizeBytes}
                onChange={(e) => setSizeBytes(e.target.value)}
                placeholder="e.g. 245760"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Linked Task (Optional)
              </label>
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {catalogs.tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Save Document"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DocumentsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canManageAll,
  currentUserId,
}: DocumentsWorkspaceProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialData.items);
  const [categoryCounts, setCategoryCounts] = useState(
    initialData.categoryCounts
  );

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");

  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchDocuments(overrides?: {
    search?: string;
    category?: string;
    clientId?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qCat = overrides?.category ?? categoryFilter;
    const qClient = overrides?.clientId ?? clientFilter;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qCat) params.set("category", qCat);
    if (qClient) params.set("clientId", qClient);

    try {
      const response = await fetch(`/api/admin/documents?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListDocumentsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load documents.",
        });
        return;
      }

      setDocuments(payload.items);
      if (payload.categoryCounts) setCategoryCounts(payload.categoryCounts);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading documents.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchDocuments();
  }

  async function handleDelete(doc: DocumentRecord) {
    if (!window.confirm(`Remove document '${doc.title}' from the vault?`)) {
      return;
    }

    setDeletingId(doc.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/documents/${doc.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete document.",
        });
        return;
      }
      setFeedback({ type: "success", text: `Removed '${doc.title}'.` });
      await fetchDocuments();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting document.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const totalCount = Object.values(categoryCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Document Vault &amp; Client Assets
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Centralized repository for proposals, signed contracts, invoices,
            project briefs, and creative deliverables.
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Register Document
          </Button>
        ) : null}
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setCategoryFilter("");
            void fetchDocuments({ category: "" });
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            categoryFilter === ""
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          All ({totalCount})
        </button>
        {DOCUMENT_CATEGORY_VALUES.map((cat) => {
          const meta = DOCUMENT_CATEGORY_META[cat];
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                void fetchDocuments({ category: cat });
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {meta.label} ({categoryCounts[cat] ?? 0})
            </button>
          );
        })}
      </div>

      {/* Search & Client Filter */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, filename, client, project, or contract..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <div className="w-full sm:w-56">
          <select
            value={clientFilter}
            onChange={(e) => {
              const val = e.target.value;
              setClientFilter(val);
              void fetchDocuments({ clientId: val });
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
        </div>

        <Button type="submit" variant="secondary" disabled={loading}>
          {loading ? "Filtering..." : "Search"}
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

      {/* Vault Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Linked Records</th>
                <th className="px-4 py-3">File Info</th>
                <th className="px-4 py-3">Added By</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {documents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No documents found matching the current filters.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => {
                  const meta = DOCUMENT_CATEGORY_META[doc.category];
                  const canRemove =
                    canManageAll || doc.uploadedByUserId === currentUserId;
                  return (
                    <tr key={doc.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2">
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                          <div>
                            <p className="font-semibold text-foreground">
                              {doc.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {doc.fileName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {doc.clientId ? (
                          <Link
                            href={`/admin/clients/${doc.clientId}`}
                            className="block font-medium text-foreground hover:underline"
                          >
                            {doc.clientName}
                          </Link>
                        ) : null}
                        {doc.contractId ? (
                          <Link
                            href={`/admin/contracts/${doc.contractId}`}
                            className="block text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {doc.contractNumber}
                          </Link>
                        ) : null}
                        {doc.projectId ? (
                          <Link
                            href={`/admin/projects/${doc.projectId}`}
                            className="block text-muted-foreground hover:underline"
                          >
                            {doc.projectCode} · {doc.projectName}
                          </Link>
                        ) : null}
                        {!doc.clientId &&
                        !doc.contractId &&
                        !doc.projectId &&
                        !doc.taskId ? (
                          <span className="text-muted-foreground">
                            General Vault
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <p>{doc.mimeType ?? "Document"}</p>
                        <p>{formatFileSize(doc.sizeBytes)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <p className="text-foreground">
                          {doc.uploadedByUserName ?? "Team"}
                        </p>
                        <p>{formatShortDate(doc.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            <span>Open</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          {canRemove ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={deletingId === doc.id}
                              onClick={() => void handleDelete(doc)}
                              title="Delete document"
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

      {modalOpen ? (
        <RegisterDocumentModal
          catalogs={catalogs}
          onClose={() => setModalOpen(false)}
          onCreated={(doc) => {
            setModalOpen(false);
            setFeedback({
              type: "success",
              text: `Registered '${doc.title}' in the Document Vault.`,
            });
            void fetchDocuments();
          }}
        />
      ) : null}
    </div>
  );
}
