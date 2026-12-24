"use client";

import React, { useState } from "react";
import { backendSignOut } from "@/lib/backend-v2";
import { logoutManufacturerWithApi } from "@/lib/manufacturerAuth";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  Factory,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  UserRound,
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
  accentColor?: "indigo" | "magenta";
}[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "products", label: "Products", icon: Package, accentColor: "magenta" },
  {
    key: "orders",
    label: "Orders & Production",
    icon: ClipboardList,
    accentColor: "indigo",
  },
  {
    key: "support",
    label: "Customer Support",
    icon: MessageSquareText,
    accentColor: "indigo",
  },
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
    <div className="min-h-screen bg-[#FFFFFF] font-sans text-[#111827]">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close manufacturer menu overlay"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#111827]/40 md:hidden"
        />
      )}

      <aside
        id="manufacturer-main-menu"
        className={`fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-y-auto border-r border-[#E5E7EB] bg-[#F8F9FA] p-4 transition-transform duration-300 ease-in-out md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="mb-6 flex items-center gap-3 rounded-lg px-2 py-2 text-left cursor-pointer"
          aria-label="Mindful Photography Manufacturer Dashboard"
        >
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#18181B] text-[#FFFFFF]">
            <Factory className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-tight text-[#111827]">
              Mindful Photography
            </span>
            <span className="mt-0.5 block text-xs text-[#6B7280]">
              Manufacturer Portal
            </span>
          </span>
        </button>

        <div className="mb-2 flex items-center justify-between border-t border-[#E5E7EB] px-2 pt-4 pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Main menu
          </p>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close main menu"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#FFFFFF] hover:text-[#111827] md:hidden"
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
                className={`relative flex w-full items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? "border-[#FF5C35] bg-[#FFF4F0] font-semibold text-[#111827]"
                    : "border-transparent font-medium text-[#6B7280] hover:bg-[#FFFFFF] hover:text-[#111827]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#FF5C35]" : "text-[#6B7280]"
                  }`}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{item.label}</span>
                {item.accentColor === "magenta" && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#DB2777]"
                    aria-hidden="true"
                  />
                )}
                {item.accentColor === "indigo" && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#4F46E5]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[#E5E7EB] pt-4">
          <button
            type="button"
            onClick={async () => {
              setMobileOpen(false);
              await logoutManufacturerWithApi();
              void backendSignOut(false);
              window.dispatchEvent(new Event("mp-portal-data-updated"));
              window.location.replace("/manufacturer/login");
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#6B7280] transition-colors hover:bg-[#FFFFFF] hover:text-[#111827] cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 bg-[#FFFFFF] md:ml-[256px]">
        <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 text-[#111827] md:left-[256px] md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-controls="manufacturer-main-menu"
              aria-label="Open manufacturer menu"
              className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-2 text-[#111827] hover:bg-[#F8F9FA] md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-[#111827]">
              Mindful Photography
            </span>
            <span className="hidden text-xs text-[#6B7280] sm:inline">
              / Manufacturer workspace
            </span>
          </div>
          <span className="hidden items-center gap-2 text-xs font-medium text-[#6B7280] sm:inline-flex">
            <span
              className="h-2 w-2 rounded-full bg-[#1E9E63]"
              aria-hidden="true"
            />
            Manufacturer Portal
          </span>
        </header>

        <div className="mx-auto max-w-7xl px-4 pb-10 pt-24 sm:px-5 md:px-8">
          <div className="flex flex-col gap-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
