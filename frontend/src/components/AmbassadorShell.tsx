"use client";

import { backendSignOut } from "@/lib/backend-v2";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { AMBASSADOR_SESSION_KEY, type AmbassadorSession } from "@/lib/ambassador-demo";
import { listPostNotificationsForAmbassador } from "@/lib/portal-data";

type NavId =
  | "dashboard"
  | "customers"
  | "orders"
  | "commissions"
  | "notifications"
  | "showcase";

const NAV_ITEMS: {
  id: NavId;
  label: string;
  icon: React.ElementType;
  accent?: "indigo" | "magenta";
}[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "customers", label: "Customer Details", icon: Users },
  { id: "orders", label: "Customer Orders", icon: ClipboardList, accent: "indigo" },
  { id: "commissions", label: "Commission & Payments", icon: Wallet },
  { id: "notifications", label: "Notifications", icon: Bell, accent: "indigo" },
  { id: "showcase", label: "Our Product", icon: Package, accent: "magenta" },
];

interface AmbassadorShellProps {
  session: AmbassadorSession;
  activeNav?: NavId | null;
  unreadNotifications?: number;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  onNavigate?: (id: NavId) => void;
  onProfileClick?: () => void;
}

export function AmbassadorShell({
  session,
  activeNav = "showcase",
  unreadNotifications,
  title,
  subtitle,
  children,
  onNavigate,
  onProfileClick,
}: AmbassadorShellProps) {
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const computedUnread =
    unreadNotifications !== undefined
      ? unreadNotifications
      : listPostNotificationsForAmbassador(session.ambassadorId).filter(
          (n) => !n.read
        ).length;

  function handleLogout() {
    window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);void backendSignOut();
    router.replace("/ambassador/auth");
  }

  function handleNavClick(id: NavId) {
    setMobileNavOpen(false);
    if (onNavigate) {
      onNavigate(id);
      return;
    }
    if (id === "showcase") {
      router.push("/ambassador/showcase");
      return;
    }
    router.push(
      id === "dashboard"
        ? "/ambassador/dashboard"
        : `/ambassador/dashboard?section=${id}`
    );
  }

  return (
    <div className="admin-shell min-h-screen bg-[#FFFFFF] text-[#111827]">
      <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 text-[#111827] sm:px-5 md:left-[256px] md:px-8">
        <div className="flex w-full min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-expanded={mobileNavOpen}
              aria-controls="ambassador-main-menu"
              aria-label="Open main menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] shadow-sm md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="max-w-[112px] shrink-0 text-xs font-semibold leading-tight text-[#111827] sm:max-w-[132px] sm:text-sm">
              Mindful Photography
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavClick("notifications")}
              aria-label="Open notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] transition-colors hover:bg-[#F8F9FA]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {computedUnread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF5C35] px-1 text-[9px] font-bold text-white">
                  {computedUnread > 9 ? "9+" : computedUnread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onProfileClick) onProfileClick();
                else router.push("/ambassador/dashboard?section=profile");
              }}
              aria-label="Open my profile"
              className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-[#FFFFFF] p-0 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F8F9FA] cursor-pointer lg:h-auto lg:w-auto lg:justify-start lg:px-4 lg:py-2"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4F0] text-[#FF5C35]">
                <UserRound className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="hidden max-w-[120px] truncate lg:inline lg:max-w-none">
                {session.name}
              </span>
            </button>
          </div>
        </div>
      </header>

      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close main menu overlay"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-[#111827]/40 md:hidden"
        />
      )}

      <div className="min-w-0 md:ml-[256px]">
        <aside
          id="ambassador-main-menu"
          className={`admin-sidebar fixed left-0 top-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto p-4 transition-transform duration-300 ease-in-out md:translate-x-0 ${
            mobileNavOpen
              ? "translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }`}
        >
          <div className="mb-6 flex items-center justify-between gap-2 px-2 pt-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#18181B] text-sm font-bold text-[#FFFFFF]">
                MP
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#111827] leading-tight">
                  Mindful Photography
                </span>
                <span className="block text-xs text-[#6B7280]">
                  Ambassador Portal
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close main menu"
              className="rounded-lg p-2 text-[#6B7280] hover:bg-[#FFFFFF] md:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <p className="mb-3 border-t border-[#E5E7EB] px-3 pt-4 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Main menu
          </p>
          <nav className="flex flex-col gap-1" aria-label="Ambassador menu">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`admin-nav-link w-full text-left cursor-pointer ${
                    active ? "admin-nav-link-active" : ""
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? "text-[#FF5C35]"
                        : item.accent === "magenta"
                          ? "text-[#DB2777]"
                          : item.accent === "indigo"
                            ? "text-[#4F46E5]"
                            : "text-[#6B7280]"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.id === "notifications" && computedUnread > 0 && (
                    <span className="rounded-full bg-[#FF5C35] px-2 py-0.5 text-[10px] font-bold text-[#FFFFFF]">
                      {computedUnread}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={handleLogout}
              className="admin-nav-link w-full text-left cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </aside>

        <div aria-hidden="true" className="h-16" /><main className="mx-auto max-w-7xl p-4 pt-8 sm:p-5 md:p-8">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              Ambassador Portal
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">
              {title}
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">{subtitle}</p>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
