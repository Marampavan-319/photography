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
  activeNav?: NavId;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AmbassadorShell({
  session,
  activeNav = "showcase",
  title,
  subtitle,
  children,
}: AmbassadorShellProps) {
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  function handleLogout() {
    window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
    router.replace("/ambassador/auth");
  }

  function handleNavClick(id: NavId) {
    setMobileNavOpen(false);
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
    <div className="min-h-screen bg-surface text-on-surface">
      <header className="sticky top-0 z-30 h-[76px] border-b-4 border-tertiary border-gold-frame bg-surface-container-lowest">
        <div className="box-border flex h-full w-full min-w-0 items-center justify-between gap-4 pl-4 pr-8 md:pl-8 md:pr-12 lg:pl-8 lg:pr-16">
          <div>
            <p className="font-headline text-xl font-semibold text-primary">
              Mindful Photography
            </p>
            <p className="text-base font-semibold text-secondary">
              Ambassador Workspace
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/ambassador/dashboard?section=profile")}
            aria-label="Open my profile"
            className="flex shrink-0 items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary-container sm:px-4 sm:text-base cursor-pointer"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-primary">
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="max-w-[120px] truncate sm:max-w-none">
              {session.name}
            </span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pt-5 md:px-8 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-expanded={mobileNavOpen}
          aria-controls="ambassador-main-menu"
          className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-base font-semibold text-primary shadow-sm cursor-pointer"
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
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <div className="grid w-full min-w-0 max-w-none grid-cols-1 gap-6 overflow-x-hidden px-4 py-6 md:px-8 lg:ml-[300px] lg:w-[calc(100%-300px)] lg:px-8 xl:px-10 2xl:px-14">
        <aside
          id="ambassador-main-menu"
          className={`fixed inset-y-0 left-0 z-50 w-[min(20rem,85vw)] overflow-y-auto rounded-r-2xl border-r border-outline-variant bg-surface-container-lowest p-3 shadow-xl transition-transform duration-300 ease-in-out lg:fixed lg:top-[76px] lg:bottom-0 lg:left-0 lg:z-40 lg:h-[calc(100vh-76px)] lg:w-[300px] lg:translate-x-0 lg:rounded-none lg:border-y-0 lg:border-l-0 lg:shadow-none ${
            mobileNavOpen
              ? "translate-x-0"
              : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="flex items-center justify-between px-3 py-3">
            <p className="text-base font-semibold uppercase tracking-wider text-on-surface-variant">
              Main menu
            </p>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close main menu"
              className="rounded-lg p-2 text-primary hover:bg-primary-container lg:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <nav className="grid gap-3" aria-label="Ambassador menu">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-4 text-left text-base font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-primary text-on-primary shadow-sm"
                      : "text-on-surface-variant hover:bg-primary-container hover:text-primary"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-6 border-t border-outline-variant pt-4">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-4 text-left text-base font-semibold text-on-surface-variant transition-colors hover:bg-primary-container hover:text-primary cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </aside>

        <main className="w-full min-w-0">
          <div className="mb-6">
            <p className="text-base font-semibold uppercase tracking-wider text-secondary">
              Ambassador Portal
            </p>
            <h1 className="mt-1 font-headline text-4xl font-semibold text-primary">
              {title}
            </h1>
            <p className="mt-2 text-base text-on-surface-variant">{subtitle}</p>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
