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
  MessageSquareText,
} from "lucide-react";

export type MfgTab =
  | "dashboard"
  | "products"
  | "orders"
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
    <div className="admin-shell min-h-screen font-body">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close manufacturer menu overlay"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      <aside
        id="manufacturer-main-menu"
        className={`admin-sidebar fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-y-auto p-4 shadow-sm transition-transform duration-300 ease-in-out md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="mb-8 flex items-center gap-3 rounded-lg px-2 py-2 text-left cursor-pointer"
          aria-label="Mindful Photography Manufacturer Dashboard"
        >
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFEBE6] text-[#756B63]">
            <Factory className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-tight text-[#34312E]">
              Mindful Photography
            </span>
            <span className="mt-1 block text-xs text-[#77736D]">
              Manufacturer Portal
            </span>
          </span>
        </button>

        <div className="mb-3 flex items-center justify-between border-t border-[#E6E2DC] px-2 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8B8178]">
            Main menu
          </p>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close main menu"
            className="rounded-lg p-2 text-[#77736D] hover:bg-[#EFEBE6] md:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Manufacturer menu">
          {MANUFACTURER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                aria-current={active ? "page" : undefined}
                className={`admin-nav-link w-full text-left cursor-pointer ${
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

        <div className="mt-auto border-t border-[#E6E2DC] pt-4">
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
            className="admin-nav-link w-full cursor-pointer text-left"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Log Out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 md:ml-64">
        <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#E6E2DC] bg-white px-4 text-[#45413D] shadow-sm md:left-64 md:px-8">\n          <div className="flex items-center gap-3"><span className="text-sm font-semibold">Mindful Photography</span><span className="text-xs text-[#77736D]">/ Manufacturer workspace</span></div>\n          <span className="hidden text-xs text-[#77736D] sm:block">Manufacturer Portal</span>\n        </header>\n        <div className="fixed left-4 top-20 z-20 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="manufacturer-main-menu"
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-semibold text-[#45413D] shadow-sm cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            Open Main Menu
          </button>
        </div>

        <div className="mx-auto max-w-7xl px-4 pb-8 pt-24 sm:px-5 md:px-8">\n          <div className="flex flex-col gap-6">
          {children}
        </div>
      </main>
    </div>
  );
}
