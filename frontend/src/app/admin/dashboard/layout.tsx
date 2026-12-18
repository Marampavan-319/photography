"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Boxes, CheckCircle2, ClipboardList, CreditCard, History, LayoutDashboard, LogOut, Menu, Package, Plus, Store, UserRound, UserRoundCog, Users, X } from "lucide-react";
import { AdminPostComposerModal } from "@/components/admin/AdminPostComposerModal";

const ADMIN_SESSION_KEY = "mindful_admin_authenticated";
const ADMIN_PROFILE_KEY = "mindful_admin_profile";
const ADMIN_AUTH_EVENT = "mp-admin-auth-updated";

function subscribeAdminAuth(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(ADMIN_AUTH_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(ADMIN_AUTH_EVENT, listener);
  };
}

function getAdminAuthSnapshot(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === "true";
  } catch {
    return false;
  }
}

function getAdminAuthServerSnapshot(): boolean {
  return false;
}

function subscribeAdminProfile(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("mp-portal-data-updated", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("mp-portal-data-updated", listener);
  };
}

function getAdminProfilePhotoSnapshot(): string {
  try {
    const saved = localStorage.getItem(ADMIN_PROFILE_KEY);
    return saved ? String(JSON.parse(saved).photo || "") : "";
  } catch {
    return "";
  }
}

function getAdminProfilePhotoServerSnapshot(): string {
  return "";
}

function getAdminProfileNameSnapshot(): string {
  try {
    const saved = localStorage.getItem(ADMIN_PROFILE_KEY);
    return saved ? String(JSON.parse(saved).name || "Admin") : "Admin";
  } catch {
    return "Admin";
  }
}

function getAdminProfileNameServerSnapshot(): string {
  return "Admin";
}

const navigation = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/dashboard/products", label: "Our Product", icon: Boxes, accent: "magenta" as const },
  { href: "/admin/dashboard/orders", label: "Orders", icon: ClipboardList, accent: "indigo" as const },
  { href: "/admin/dashboard/stock", label: "Stock Management", icon: Package, accent: "magenta" as const },
  { href: "/admin/dashboard/customers", label: "Customer Management", icon: Users },
  { href: "/admin/dashboard/ambassadors", label: "Ambassador Management", icon: UserRoundCog, accent: "indigo" as const },
  { href: "/admin/dashboard/manufacturers", label: "Manufacturer Management", icon: Store },
  { href: "/admin/dashboard/payments-alerts", label: "Payments & Alerts", icon: CreditCard },
  { href: "/admin/dashboard/histories", label: "Histories", icon: History },
];

export default function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthenticated = useSyncExternalStore(
    subscribeAdminAuth,
    getAdminAuthSnapshot,
    getAdminAuthServerSnapshot,
  );
  const profilePhoto = useSyncExternalStore(
    subscribeAdminProfile,
    getAdminProfilePhotoSnapshot,
    getAdminProfilePhotoServerSnapshot,
  );
  const adminName = useSyncExternalStore(
    subscribeAdminProfile,
    getAdminProfileNameSnapshot,
    getAdminProfileNameServerSnapshot,
  );
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postBanner, setPostBanner] = useState("");

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsSidebarOpen(false);
    setIsProfileOpen(false);
  }

  useEffect(() => {
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) !== "true") {
      router.replace("/admin/login");
    }
  }, [router]);

  function handleLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    window.dispatchEvent(new Event(ADMIN_AUTH_EVENT));
    setIsSidebarOpen(false);
    setIsProfileOpen(false);
    router.replace("/admin/login");
    router.refresh();
  }

  if (!isAuthenticated) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FFFFFF] text-sm text-[#6B7280]">
        Checking Admin access...
      </div>
    );
  }

  return (
    <div className="admin-shell min-h-screen bg-[#FFFFFF] text-[#111827]">
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-[#111827]/40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        aria-label="Admin navigation"
        className={`admin-sidebar fixed left-0 top-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto p-4 transition-transform duration-300 ease-in-out md:translate-x-0 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-6 flex items-center justify-between gap-2 px-2 pt-2">
          <Link href="/admin/dashboard" className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#18181B] text-sm font-bold text-[#FFFFFF]">MP</span>
            <span><span className="block text-sm font-semibold text-[#111827]">Mindful Photography</span><span className="block text-xs text-[#6B7280]">Admin workspace</span></span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#FFFFFF] md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 border-t border-[#E5E7EB] px-3 pt-4 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Workspace</p>
        <nav className="flex flex-col gap-1">
          {navigation.map(({ href, label, icon: Icon, exact, accent }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`admin-nav-link ${active ? "admin-nav-link-active" : ""}`}
                onClick={() => setIsSidebarOpen(false)}
              >
                <Icon
                  size={17}
                  className={
                    active
                      ? "text-[#FF5C35]"
                      : accent === "magenta"
                        ? "text-[#DB2777]"
                        : accent === "indigo"
                          ? "text-[#4F46E5]"
                          : "text-[#6B7280]"
                  }
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-[#E5E7EB] pt-4">
          <button type="button" onClick={handleLogout} className="admin-nav-link w-full text-left text-[#6B7280] hover:bg-[#FFFFFF] hover:text-[#111827]">
            <LogOut size={17} /><span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 md:ml-[256px]">
        <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 text-[#111827] sm:px-5 md:left-[256px] md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-controls="admin-sidebar"
              aria-expanded={isSidebarOpen}
              className="rounded-lg p-2 text-[#111827] transition hover:bg-[#F8F9FA] md:hidden"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div><p className="text-sm font-semibold text-[#111827]">Administration</p><p className="text-xs text-[#6B7280]">Mindful Photography</p></div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                setIsPostModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition hover:bg-[#E04A26] cursor-pointer"
            >
              <Plus size={15} aria-hidden="true" />
              <span>Post (+)</span>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label="Open admin profile"
                aria-haspopup="true"
                aria-expanded={isProfileOpen}
                onClick={() => setIsProfileOpen((open) => !open)}
                className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] transition hover:bg-[#F8F9FA]"
              >
                {profilePhoto ? <img src={profilePhoto} alt="Admin profile" className="h-full w-full object-cover" /> : <UserRound size={20} strokeWidth={1.7} />}
              </button>

              {isProfileOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close profile menu"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setIsProfileOpen(false)}
                />
                <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-[#111827] shadow-lg">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#F8F9FA] text-[#111827]">
                      {profilePhoto ? <img src={profilePhoto} alt="Admin profile" className="h-full w-full object-cover" /> : <UserRound size={23} strokeWidth={1.6} />}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">Admin</p>
                      <p className="text-xs text-[#6B7280]">Administrator</p>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#E5E7EB] pt-3">
                    <Link
                      href="/admin/dashboard/profile"
                      onClick={() => setIsProfileOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#FFF4F0]"
                    >
                      View profile
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </header>
        <div aria-hidden="true" className="h-16" />
        <main className="mx-auto max-w-7xl p-4 sm:p-5 md:p-8">
          {postBanner && (
            <div
              role="status"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] px-4 py-3 text-xs text-[#1E9E63]"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 size={16} className="shrink-0 text-[#1E9E63]" />
                {postBanner}
              </span>
              <div className="flex items-center gap-3">
                <Link
                  href="/admin/dashboard/histories?tab=Posts"
                  onClick={() => setPostBanner("")}
                  className="font-semibold underline hover:text-[#111827]"
                >
                  View Posts History
                </Link>
                <button
                  type="button"
                  onClick={() => setPostBanner("")}
                  aria-label="Dismiss post confirmation"
                  className="text-[#1E9E63] hover:text-[#111827] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      <AdminPostComposerModal
        open={isPostModalOpen}
        onClose={() => setIsPostModalOpen(false)}
        adminName={adminName}
        adminPhoto={profilePhoto}
        onPublished={(info) => setPostBanner(info.message)}
      />
    </div>
  );
}
