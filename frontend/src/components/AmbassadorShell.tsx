"use client";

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

const NAV_ITEMS: { id: NavId; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "customers", label: "Customer Details", icon: Users },
  { id: "orders", label: "Customer Orders", icon: ClipboardList },
  { id: "commissions", label: "Commission & Payments", icon: Wallet },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "showcase", label: "Product Showcase", icon: Package },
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
    window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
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
    <div className="admin-shell min-h-screen">
      <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#E6E2DC] bg-white px-4 text-[#45413D] shadow-sm sm:px-5 md:left-[256px] md:px-8">
        <div className="flex w-full items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#45413D]">
              Mindful Photography
            </p>
            <p className="text-xs text-[#77736D]">
              Ambassador Workspace{session.college ? ` · ${session.college}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onProfileClick) onProfileClick();
              else router.push("/ambassador/dashboard?section=profile");
            }}
            aria-label="Open my profile"
            className="flex shrink-0 items-center gap-2 rounded-full border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-semibold text-[#45413D] transition-colors hover:bg-[#EFEBE6] sm:px-4"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFEBE6] text-[#756B63]">
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="max-w-[120px] truncate sm:max-w-none">
              {session.name}
            </span>
          </button>
        </div>
      </header>

      <div className="fixed left-4 top-20 z-20 md:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-expanded={mobileNavOpen}
          aria-controls="ambassador-main-menu"
          className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-semibold text-[#45413D] shadow-sm"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          Open Main Menu
        </button>
      </div>

      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close main menu overlay"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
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
          <div className="mb-8 flex items-center justify-between gap-2 px-2 pt-2">
            <p className="text-sm font-bold text-[#34312E]">
              Main menu
            </p>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close main menu"
              className="rounded-lg p-2 text-[#77736D] hover:bg-[#EFEBE6] md:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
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
                  className={`admin-nav-link w-full text-left ${
                    active
                      ? "admin-nav-link-active"
                      : "text-[#77736D] hover:bg-[#EFEBE6] hover:text-[#34312E]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  {item.id === "notifications" && computedUnread > 0 && (
                    <span className="rounded-full bg-[#34312E] px-2 py-0.5 text-[10px] font-bold text-white">
                      {computedUnread}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto border-t border-[#E6E2DC] pt-4">
            <button
              type="button"
              onClick={handleLogout}
              className="admin-nav-link w-full text-left"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </aside>

        <div aria-hidden="true" className="h-16" /><main className="mx-auto max-w-7xl p-4 pt-8 sm:p-5 md:p-8">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8B8178]">
              Ambassador Portal
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">
              {title}
            </h1>
            <p className="mt-1 text-sm text-[#77736D]">{subtitle}</p>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
