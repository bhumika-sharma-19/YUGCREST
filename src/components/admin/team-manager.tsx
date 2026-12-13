"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/team/schema";
import type { TeamMemberRecord } from "@/lib/team/service";

interface RoleOption {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

interface DepartmentOption {
  id: string;
  name: string;
  slug: string;
}

import { formatMinutesAsHours } from "@/components/admin/time-tracker-panel";
import type { TeamWorkloadRecord } from "@/lib/time-entries/service";

interface TeamManagerProps {
  initialMembers: TeamMemberRecord[];
  initialTotal: number;
  roles: RoleOption[];
  departments: DepartmentOption[];
  workload: TeamWorkloadRecord[];
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
  isOwner: boolean;
  currentUserId: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

const STATUS_BADGE: Record<TeamMemberRecord["employmentStatus"], string> = {
  ACTIVE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ON_LEAVE: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  INACTIVE: "border-border bg-muted text-muted-foreground",
  TERMINATED: "border-destructive/30 bg-destructive/10 text-destructive",
};

function formatDateInput(iso: string): string {
  return iso.slice(0, 10);
}

export function TeamManager({
  initialMembers,
  initialTotal,
  roles,
  departments,
  workload,
  canCreate,
  canUpdate,
  canArchive,
  isOwner,
  currentUserId,
}: TeamManagerProps) {
  const router = useRouter();

  const [members, setMembers] = useState<TeamMemberRecord[]>(initialMembers);
  const [total, setTotal] = useState(initialTotal);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMemberRecord | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const assignableRoles = isOwner
    ? roles
    : roles.filter((r) => r.slug !== "owner");

  const defaultRoleId =
    assignableRoles.find((r) => r.slug === "sales_executive")?.id ??
    assignableRoles[0]?.id ??
    "";
  const defaultDepartmentId = departments[0]?.id ?? "";

  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    departmentId: defaultDepartmentId,
    designation: "",
    roleId: defaultRoleId,
    joiningDate: "2026-12-04",
    employmentStatus: "ACTIVE" as TeamMemberRecord["employmentStatus"],
    initialPassword: "",
    notes: "",
  });

  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    departmentId: "",
    designation: "",
    roleId: "",
    joiningDate: "",
    employmentStatus: "ACTIVE" as TeamMemberRecord["employmentStatus"],
    notes: "",
  });

  async function reloadMembers(overrides?: {
    search?: string;
    departmentId?: string;
    status?: string;
    includeArchived?: boolean;
  }) {
    const nextSearch = overrides?.search ?? search;
    const nextDept = overrides?.departmentId ?? departmentFilter;
    const nextStatus = overrides?.status ?? statusFilter;
    const nextArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextDept) params.set("departmentId", nextDept);
    if (nextStatus) params.set("status", nextStatus);
    if (nextArchived) params.set("includeArchived", "true");

    const response = await fetch(`/api/admin/team?${params.toString()}`);
    const payload = (await response.json()) as {
      ok?: boolean;
      items?: TeamMemberRecord[];
      total?: number;
      error?: string;
    };

    if (response.ok && payload.ok && payload.items) {
      setMembers(payload.items);
      setTotal(payload.total ?? payload.items.length);
    } else if (payload.error) {
      setFeedback({ type: "error", message: payload.error });
    }
  }

  async function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await reloadMembers();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setBusy(true);

    try {
      const response = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        member?: TeamMemberRecord;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          message: payload.error ?? "Failed to create team member.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Added ${payload.member?.fullName} (${payload.member?.employeeCode}).`,
      });
      setShowCreateForm(false);
      setCreateForm({
        fullName: "",
        email: "",
        phone: "",
        departmentId: defaultDepartmentId,
        designation: "",
        roleId: defaultRoleId,
        joiningDate: "2026-12-04",
        employmentStatus: "ACTIVE",
        initialPassword: "",
        notes: "",
      });
      await reloadMembers();
      router.refresh();
    } catch {
      setFeedback({ type: "error", message: "Network error while saving." });
    } finally {
      setBusy(false);
    }
  }

  function startEdit(member: TeamMemberRecord) {
    setShowCreateForm(false);
    setFeedback(null);
    setEditingMember(member);
    setEditForm({
      fullName: member.fullName,
      phone: member.phone ?? "",
      departmentId: member.department.id,
      designation: member.designation,
      roleId: member.user?.role.id ?? defaultRoleId,
      joiningDate: formatDateInput(member.joiningDate),
      employmentStatus: member.employmentStatus,
      notes: member.notes ?? "",
    });
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMember) return;
    setFeedback(null);
    setBusy(true);

    try {
      const response = await fetch(`/api/admin/team/${editingMember.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...editForm, action: "update" }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        member?: TeamMemberRecord;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          message: payload.error ?? "Failed to update team member.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Updated ${payload.member?.fullName}.`,
      });
      setEditingMember(null);
      await reloadMembers();
      router.refresh();
    } catch {
      setFeedback({ type: "error", message: "Network error while updating." });
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveToggle(
    member: TeamMemberRecord,
    action: "archive" | "restore"
  ) {
    setFeedback(null);
    setBusy(true);

    try {
      const response = await fetch(`/api/admin/team/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          message: payload.error ?? `Failed to ${action} team member.`,
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `${action === "archive" ? "Archived" : "Restored"} ${member.fullName}.`,
      });
      await reloadMembers();
      router.refresh();
    } catch {
      setFeedback({ type: "error", message: "Network error during update." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Team, Roles &amp; Departments
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage YUGCREST employees, assigned RBAC roles, and departments (
            {total} {total === 1 ? "member" : "members"}). Restricted salary
            records remain isolated in Finance.
          </p>
        </div>

        {canCreate ? (
          <Button
            type="button"
            onClick={() => {
              setEditingMember(null);
              setFeedback(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="gap-1.5"
          >
            {showCreateForm ? (
              <>
                <X className="size-4" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="size-4" />
                Add Team Member
              </>
            )}
          </Button>
        ) : null}
      </div>

      {/* Feedback Banner */}
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      {/* Create Form */}
      {showCreateForm && canCreate ? (
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-card-foreground">
              Add New Team Member
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCreateForm(false)}
            >
              Cancel
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Full Name *
              </label>
              <input
                required
                value={createForm.fullName}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="Priya Sharma"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Work Email *
              </label>
              <input
                required
                type="email"
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="priya@yugcrest.com"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Phone
              </label>
              <input
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="+91 98XXXXXXXX"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Department *
              </label>
              <select
                required
                value={createForm.departmentId}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, departmentId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Designation *
              </label>
              <input
                required
                value={createForm.designation}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, designation: e.target.value }))
                }
                placeholder="Sales Executive"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                RBAC Role *
              </label>
              <select
                required
                value={createForm.roleId}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, roleId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {assignableRoles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Joining Date *
              </label>
              <input
                required
                type="date"
                value={createForm.joiningDate}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, joiningDate: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Employment Status
              </label>
              <select
                value={createForm.employmentStatus}
                onChange={(e) =>
                  setCreateForm((p) => ({
                    ...p,
                    employmentStatus: e.target
                      .value as TeamMemberRecord["employmentStatus"],
                  }))
                }
                className={INPUT_CLASS}
              >
                {EMPLOYMENT_STATUS_VALUES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Initial Login Password (optional)
              </label>
              <input
                type="password"
                value={createForm.initialPassword}
                onChange={(e) =>
                  setCreateForm((p) => ({
                    ...p,
                    initialPassword: e.target.value,
                  }))
                }
                placeholder="Min 8 chars (optional)"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : "Create Team Member"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Edit Form */}
      {editingMember && canUpdate ? (
        <form
          onSubmit={handleEditSubmit}
          className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-card-foreground">
              Edit {editingMember.fullName} ({editingMember.employeeCode})
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditingMember(null)}
            >
              Cancel
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Full Name *
              </label>
              <input
                required
                value={editForm.fullName}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, fullName: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Phone
              </label>
              <input
                value={editForm.phone}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, phone: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Department *
              </label>
              <select
                required
                value={editForm.departmentId}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, departmentId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Designation *
              </label>
              <input
                required
                value={editForm.designation}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, designation: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                RBAC Role *
              </label>
              <select
                required
                value={editForm.roleId}
                disabled={editingMember.user?.role.slug === "owner" && !isOwner}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, roleId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {roles
                  .filter(
                    (r) =>
                      isOwner ||
                      r.slug !== "owner" ||
                      r.id === editingMember.user?.role.id
                  )
                  .map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Employment Status
              </label>
              <select
                value={editForm.employmentStatus}
                onChange={(e) =>
                  setEditForm((p) => ({
                    ...p,
                    employmentStatus: e.target
                      .value as TeamMemberRecord["employmentStatus"],
                  }))
                }
                className={INPUT_CLASS}
              >
                {EMPLOYMENT_STATUS_VALUES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Updating..." : "Save Changes"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Filters */}
      <form
        onSubmit={handleFilterSubmit}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"
      >
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, code, designation..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(e) => {
            const val = e.target.value;
            setDepartmentFilter(val);
            void reloadMembers({ departmentId: val });
          }}
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((dept) => (
            <option key={dept.id} value={dept.id}>
              {dept.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            const val = e.target.value;
            setStatusFilter(val);
            void reloadMembers({ status: val });
          }}
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          {EMPLOYMENT_STATUS_VALUES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeArchived(checked);
              void reloadMembers({ includeArchived: checked });
            }}
          />
          Show archived
        </label>

        <Button type="submit" variant="outline" size="sm" disabled={busy}>
          Search
        </Button>
      </form>

      {/* Team Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department &amp; Designation</th>
              <th className="px-4 py-3">RBAC Role</th>
              <th className="px-4 py-3">Joining Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-sm text-muted-foreground"
                >
                  No team members match the current filter.
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const isSelf = member.user?.id === currentUserId;
                const isArchived = Boolean(member.archivedAt);

                return (
                  <tr key={member.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-card-foreground">
                        {member.fullName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member.employeeCode} · {member.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-card-foreground">
                        {member.department.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member.designation}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                        {member.user?.role.name ?? "No Login"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-muted-foreground">
                      {formatDateInput(member.joiningDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[member.employmentStatus]}`}
                      >
                        {member.employmentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canUpdate && !isArchived ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => startEdit(member)}
                            className="gap-1"
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        ) : null}

                        {canArchive && !isArchived && !isSelf ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void handleArchiveToggle(member, "archive")
                            }
                            className="gap-1 text-destructive hover:text-destructive"
                          >
                            <Archive className="size-3.5" />
                            Archive
                          </Button>
                        ) : null}

                        {canUpdate && isArchived ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void handleArchiveToggle(member, "restore")
                            }
                            className="gap-1"
                          >
                            <RotateCcw className="size-3.5" />
                            Restore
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

      {/* Delivery Workload & Logged Time (Last 30 Days) */}
      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Delivery Workload &amp; Logged Time (Last 30 Days)
            </h2>
            <p className="text-xs text-muted-foreground">
              Task allocation and logged hours across active team members over
              the trailing 30 days.
            </p>
          </div>
          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
            {workload.length} active member{workload.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="py-2.5 pr-4">Team Member</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3 text-right">Open Tasks</th>
                <th className="py-2.5 px-3 text-right">Overdue</th>
                <th className="py-2.5 px-3 text-right">Completed</th>
                <th className="py-2.5 px-3 text-right">Total Logged</th>
                <th className="py-2.5 pl-3 text-right">Billable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {workload.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    No active employee workload records available yet.
                  </td>
                </tr>
              ) : (
                workload.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-muted/30">
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-foreground">
                        {row.fullName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.employeeCode} · {row.designation}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-muted-foreground">
                      {row.departmentName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-foreground">
                      {row.openTasksCount}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className={
                          row.overdueTasksCount > 0
                            ? "inline-flex items-center rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive"
                            : "text-xs text-muted-foreground"
                        }
                      >
                        {row.overdueTasksCount}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                      {row.completedTasksCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-foreground">
                      {formatMinutesAsHours(row.loggedMinutes30d)}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {formatMinutesAsHours(row.billableMinutes30d)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
