"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  Factory,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  UserRound,
  Users,
  MessageSquareText,
} from "lucide-react";

export type MfgTab =
  | "dashboard"
  | "products"
  | "orders"
  | "ambassadors"
  | "payouts"
  | "support"
  | "profile";

export const MANUFACTURER_ACTIVE_TAB_KEY = "mp_manufacturer_active_tab_v1";

export const MANUFACTURER_NAV_ITEMS: {
  key: MfgTab;
  label: string;
  icon: React.ElementType;
}[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "products", label: "Products", icon: Package },
  { key: "orders", label: "Orders & Production", icon: ClipboardList },
  { key: "ambassadors", label: "Ambassador Applications", icon: Users },
  { key: "payouts", label: "Ambassador Payouts", icon: ClipboardList },
  { key: "support", label: "Customer Support", icon: MessageSquareText },
  { key: "profile", label: "Manufacturer Profile", icon: UserRound },
];

interface ManufacturerShellProps {
  activeTab: MfgTab;
  onSelectTab?: (tab: MfgTab) => void;
  onStatusMessage?: (msg: string) => void;
  children: React.ReactNode;
}

export function ManufacturerShell({
  activeTab,
  onSelectTab,
  onStatusMessage,
  children,
}: ManufacturerShellProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleNav(tab: MfgTab) {
    setMobileOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MANUFACTURER_ACTIVE_TAB_KEY, tab);
    }
    if (tab === "products") {
      router.push("/manufacturer/products");
      return;
    }
    if (onSelectTab) {
      onSelectTab(tab);
      return;
    }
    router.push(`/manufacturer/dashboard?tab=${tab}`);
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close manufacturer menu overlay"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <aside
        id="manufacturer-main-menu"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col overflow-y-auto border-r border-outline-variant bg-surface-container-lowest p-3 shadow-xl transition-transform duration-300 ease-in-out lg:z-40 lg:w-[300px] lg:translate-x-0 lg:rounded-none lg:shadow-none ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="flex items-center gap-3 rounded-xl px-3 py-4 text-left cursor-pointer"
          aria-label="Mindful Photography Manufacturer Dashboard"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary text-on-primary shadow-sm">
            <Factory className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-headline text-base font-semibold leading-tight text-primary">
              Mindful Photography
            </span>
            <span className="mt-1 block text-xs font-semibold text-secondary">
              Manufacturer Portal
            </span>
          </span>
        </button>

        <div className="mt-3 flex items-center justify-between border-t border-outline-variant px-3 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Main menu
          </p>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close main menu"
            className="rounded-lg p-2 text-primary hover:bg-primary-container lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="grid gap-2" aria-label="Manufacturer menu">
          {MANUFACTURER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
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

        <div className="mt-auto border-t border-outline-variant pt-4">
          <button
            type="button"
            onClick={async () => {
              setMobileOpen(false);
              try {
                const response = await fetch("/api/manufacturer/logout", {
                  method: "POST",
                  cache: "no-store",
                });
                if (!response.ok) {
                  onStatusMessage?.("Unable to log out. Please try again.");
                  return;
                }
                window.location.replace("/manufacturer/login");
              } catch {
                onStatusMessage?.(
                  "Unable to connect while logging out. Please try again."
                );
              }
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-sm font-semibold text-on-surface-variant transition-colors hover:bg-primary-container hover:text-primary cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Log Out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 lg:ml-[300px]">
        <div className="px-4 pt-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="manufacturer-main-menu"
            className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-sm font-semibold text-primary shadow-sm cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            Open Main Menu
          </button>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-8">
          {children}
        </div>
      </main>
    </div>
  );
}
