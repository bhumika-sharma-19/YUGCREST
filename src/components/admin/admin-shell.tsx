"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Banknote,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Check,
  CheckCheck,
  CheckSquare,
  CreditCard,
  ExternalLink,
  FileSignature,
  FileText,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Receipt,
  Settings,
  TrendingDown,
  UserCog,
  Users,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { BrandWordmark } from "@/components/public/brand-mark";
import type { LiveNotificationRow } from "@/app/api/admin/notifications/live/route";
import type { AdminIconName, AdminNavItem } from "@/lib/admin-navigation";
import { getRealtimeClient } from "@/lib/realtime/client";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  QueryRefreshController,
  type SealedLiveQuery,
} from "@neon/realtime/client";

const ICON_MAP: Record<AdminIconName, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  "building-2": Building2,
  briefcase: Briefcase,
  package: Package,
  "file-text": FileText,
  "file-signature": FileSignature,
  "folder-kanban": FolderKanban,
  "folder-open": FolderOpen,
  "check-square": CheckSquare,
  "user-cog": UserCog,
  receipt: Receipt,
  "credit-card": CreditCard,
  "trending-down": TrendingDown,
  banknote: Banknote,
  wallet: Wallet,
  megaphone: Megaphone,
  "bar-chart-3": BarChart3,
  zap: Zap,
  settings: Settings,
};

interface NotificationEntry {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "REMINDER" | "WARNING" | "ACTION_REQUIRED";
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

interface AdminShellProps {
  userName: string;
  userEmail: string;
  roleName: string;
  unreadNotifications: number;
  navItems: readonly AdminNavItem[];
  children: ReactNode;
}

const NAV_GROUPS: readonly AdminNavItem["group"][] = [
  "Overview",
  "CRM & Commercial",
  "Delivery & Team",
  "Finance & Growth",
  "System",
];

function isActiveNav(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getEntityHref(
  entityType: string | null,
  entityId: string | null
): string | null {
  if (!entityType || !entityId) return null;
  const normalized = entityType.toLowerCase();
  if (normalized === "lead") return `/admin/leads/${entityId}`;
  if (normalized === "client" || normalized === "onboarding" || normalized === "clientonboarding") {
    return `/admin/clients/${entityId}`;
  }
  if (normalized === "project" || normalized === "milestone") {
    return `/admin/projects/${entityId}`;
  }
  if (normalized === "task") return `/admin/tasks?taskId=${encodeURIComponent(entityId)}`;
  if (normalized === "meeting") return `/admin/leads`;
  if (normalized === "proposal") return `/admin/proposals/${entityId}`;
  if (normalized === "contract") return `/admin/contracts/${entityId}`;
  if (normalized === "invoice" || normalized === "payment") {
    return normalized === "invoice" ? `/admin/invoices/${entityId}` : `/admin/payments`;
  }
  if (normalized === "campaign") return `/admin/marketing/${entityId}`;
  if (normalized === "workflowexecution" || normalized === "automationrule") {
    return `/admin/automations`;
  }
  return null;
}

function SidebarNav({
  navItems,
  pathname,
  onNavigate,
}: {
  navItems: readonly AdminNavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin navigation" className="space-y-5 px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const items = navItems.filter((item) => item.group === group);
        if (items.length === 0) return null;

        return (
          <div key={group} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              {group}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = ICON_MAP[item.icon] ?? Wallet;
                const active = isActiveNav(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors",
                      active
                        ? "border-[#B8D8CC] bg-[#EAF6F1] font-semibold text-[#111827]"
                        : "border-transparent font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-[#4F9179]" : "text-[#6B7280]"
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export function AdminShell({
  userName,
  userEmail,
  roleName,
  unreadNotifications,
  navItems,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadOverride, setUnreadOverride] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  const unreadCount = unreadOverride ?? unreadNotifications;

  useEffect(() => {
    let cancelled = false;
    let stopListening: (() => void) | undefined;
    let unsubscribe: (() => void) | undefined;
    let refresher: QueryRefreshController<LiveNotificationRow> | undefined;

    async function fetchCapability(): Promise<{
      url: string;
      sealedQuery: SealedLiveQuery<LiveNotificationRow>;
    }> {
      const res = await fetch("/api/admin/notifications/live", {
        method: "POST",
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        url?: string;
        sealedQuery?: SealedLiveQuery<LiveNotificationRow>;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.url || !payload.sealedQuery) {
        throw new Error(payload.error ?? "Realtime capability unavailable");
      }
      return { url: payload.url, sealedQuery: payload.sealedQuery };
    }

    async function startLiveNotifications() {
      try {
        const { url, sealedQuery } = await fetchCapability();
        if (cancelled) return;

        const client = getRealtimeClient(url);
        const subscription = client.subscribe(sealedQuery);
        unsubscribe = () => subscription.unsubscribe();

        stopListening = subscription.onChange(({ data }) => {
          if (cancelled || !data) return;
          const mapped: NotificationEntry[] = data.map((row) => ({
            id: row.id,
            title: row.title,
            message: row.message,
            type: row.type,
            entityType: row.entityType,
            entityId: row.entityId,
            isRead: row.isRead,
            createdAt:
              row.createdAt instanceof Date
                ? row.createdAt.toISOString()
                : String(row.createdAt),
          }));
          setNotifications(mapped);
          setUnreadOverride(mapped.filter((item) => !item.isRead).length);
        });

        refresher = new QueryRefreshController({
          query: sealedQuery,
          subscription,
          refreshQuery: async () => (await fetchCapability()).sealedQuery,
          renewSubscription: async (replacement) => {
            await subscription.renew(replacement);
          },
          onRefreshExhausted: () => {
            // Leave existing notification fetch/manual refresh active.
          },
        });
        refresher.start();
      } catch {
        // Realtime is progressive enhancement; manual /api/admin/notifications fetch remains active.
      }
    }

    void startLiveNotifications();

    return () => {
      cancelled = true;
      refresher?.stop();
      stopListening?.();
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!notifOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifOpen]);

  async function loadNotifications() {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await fetch("/api/admin/notifications", {
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        items?: NotificationEntry[];
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setNotifError(payload.error ?? "Could not load notifications.");
        return;
      }
      const list = payload.items ?? [];
      setNotifications(list);
      setUnreadOverride(list.filter((item) => !item.isRead).length);
    } catch {
      setNotifError("Network error while loading notifications.");
    } finally {
      setNotifLoading(false);
    }
  }

  function handleToggleNotifications() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      void loadNotifications();
    }
  }

  async function handleMarkRead(notificationId?: string) {
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          notificationId ? { notificationId } : { markAll: true }
        ),
      });
      if (!res.ok) return;

      setNotifications((prev) => {
        const updated = prev.map((item) =>
          !notificationId || item.id === notificationId
            ? { ...item, isRead: true }
            : item
        );
        setUnreadOverride(updated.filter((item) => !item.isRead).length);
        return updated;
      });
    } catch {
      // Ignore transient network errors during read toggle
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const { authClient } = await import("@/lib/auth/client");
      await authClient.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="public-editorial flex min-h-screen bg-[#F9FAFB] text-[#111827]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E5E7EB] bg-white lg:flex print:hidden">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[#E5E7EB] px-5">
          <BrandWordmark href="/admin/dashboard" size={26} />
          <span className="rounded-full border border-[#B8D8CC] bg-[#EAF6F1] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#111827] uppercase">
            Admin
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          <SidebarNav navItems={navItems} pathname={pathname} />
        </div>

        <div className="border-t border-[#E5E7EB] p-4">
          <Link
            href="/"
            className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold text-[#4B5563] transition-colors hover:border-[#111827] hover:bg-white hover:text-[#111827]"
          >
            <span>Public Website</span>
            <ExternalLink className="size-3.5 text-[#7FB8A3]" />
          </Link>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/25 backdrop-blur-2xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#E5E7EB] bg-white">
            <div className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-5">
              <BrandWordmark
                href="/admin/dashboard"
                size={26}
                onClick={() => setMobileOpen(false)}
              />
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setMobileOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] transition-colors hover:text-[#111827]"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarNav
                navItems={navItems}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:border-[#111827] lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" />
            </button>
            <div className="hidden sm:flex sm:items-center sm:gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
              />
              <p className="text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                Internal Operations Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Interactive Notifications Popover */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={handleToggleNotifications}
                aria-expanded={notifOpen}
                aria-label="Toggle notifications"
                className={cn(
                  "relative inline-flex size-9 items-center justify-center rounded-lg border bg-white text-[#4B5563] transition-colors hover:border-[#111827] hover:text-[#111827]",
                  notifOpen ? "border-[#111827] text-[#111827]" : "border-[#E5E7EB]"
                )}
              >
                <Bell className="size-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -top-1.5 -right-1.5 flex min-w-4 items-center justify-center rounded-full border border-[#A5D1C1] bg-[#DDF2EA] px-1 text-[10px] font-bold text-[#111827]">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-lg sm:w-96">
                  <div className="flex items-center justify-between border-b border-[#F3F4F6] px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-[#111827]">
                        Notifications
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {unreadCount > 0
                          ? `${unreadCount} unread updates`
                          : "All caught up"}
                      </p>
                    </div>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead()}
                        className="inline-flex items-center gap-1 rounded-md border border-[#B8D8CC] bg-[#EAF6F1] px-2.5 py-1 text-[11px] font-semibold text-[#111827] transition-colors hover:bg-[#DDF2EA]"
                      >
                        <CheckCheck className="size-3 text-[#4F9179]" />
                        <span>Mark all read</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F3F4F6]">
                    {notifLoading ? (
                      <p className="px-4 py-6 text-center text-xs text-[#6B7280]">
                        Loading notifications...
                      </p>
                    ) : notifError ? (
                      <p className="px-4 py-6 text-center text-xs text-[#B91C1C]">
                        {notifError}
                      </p>
                    ) : notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#6B7280]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((item) => {
                        const targetHref = getEntityHref(
                          item.entityType,
                          item.entityId
                        );
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              "flex items-start justify-between gap-3 px-4 py-3 text-xs transition-colors",
                              item.isRead ? "bg-white" : "bg-[#F7FBF9]"
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                {!item.isRead ? (
                                  <span
                                    aria-hidden="true"
                                    className="inline-block size-1.5 shrink-0 rounded-full bg-[#4F9179]"
                                  />
                                ) : null}
                                {targetHref ? (
                                  <Link
                                    href={targetHref}
                                    onClick={() => {
                                      setNotifOpen(false);
                                      if (!item.isRead) {
                                        void handleMarkRead(item.id);
                                      }
                                    }}
                                    className="truncate font-semibold text-[#111827] hover:underline"
                                  >
                                    {item.title}
                                  </Link>
                                ) : (
                                  <p className="truncate font-semibold text-[#111827]">
                                    {item.title}
                                  </p>
                                )}
                              </div>
                              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#4B5563]">
                                {item.message}
                              </p>
                              <p className="mt-1 text-[10px] text-[#9CA3AF]">
                                {formatShortDate(item.createdAt)}
                              </p>
                            </div>

                            {!item.isRead ? (
                              <button
                                type="button"
                                aria-label="Mark notification as read"
                                onClick={() => void handleMarkRead(item.id)}
                                className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#4B5563] transition-colors hover:border-[#7FB8A3] hover:text-[#111827]"
                              >
                                <Check className="size-3" />
                              </button>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="border-t border-[#F3F4F6] bg-[#F9FAFB] px-4 py-2.5 text-right">
                    <Link
                      href="/admin/settings"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-semibold text-[#111827] hover:underline"
                    >
                      View all notifications &amp; settings
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="hidden text-right sm:block">
              <p className="text-sm leading-none font-semibold text-[#111827]">
                {userName}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {roleName} · {userEmail}
              </p>
            </div>

            <button
              type="button"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:border-[#111827] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut className="size-3.5 text-[#6B7280]" />
              <span className="hidden sm:inline">
                {isSigningOut ? "Signing out..." : "Sign Out"}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
