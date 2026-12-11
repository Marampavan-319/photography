"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Boxes, ClipboardList, CreditCard, History, LayoutDashboard, LogOut, Menu, Package, Store, UserRound, UserRoundCog, Users, X } from "lucide-react";

const ADMIN_SESSION_KEY = "mindful_admin_authenticated";
const ADMIN_PROFILE_KEY = "mindful_admin_profile";

const navigation = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/dashboard/products", label: "Products & Combos", icon: Boxes },
  { href: "/admin/dashboard/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/dashboard/stock", label: "Stock Management", icon: Package },
  { href: "/admin/dashboard/customers", label: "Customer Management", icon: Users },
  { href: "/admin/dashboard/ambassadors", label: "Ambassador Management", icon: UserRoundCog },
  { href: "/admin/dashboard/manufacturers", label: "Manufacturer Management", icon: Store },
  { href: "/admin/dashboard/payments-alerts", label: "Payments & Alerts", icon: CreditCard },
  { href: "/admin/dashboard/histories", label: "Histories", icon: History },
];

export default function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState("");

  useEffect(() => {
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) !== "true") {
      router.replace("/admin/login");
      return;
    }
    setIsAuthenticated(true);
  }, [router]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ADMIN_PROFILE_KEY);
      if (saved) setProfilePhoto(JSON.parse(saved).photo || "");
    } catch {
      setProfilePhoto("");
    }
  }, [pathname]);

  useEffect(() => {
    setIsSidebarOpen(false);
    setIsProfileOpen(false);
  }, [pathname]);

  function handleLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setIsAuthenticated(false);
    setIsSidebarOpen(false);
    setIsProfileOpen(false);
    router.replace("/admin/login");
    router.refresh();
  }

  if (!isAuthenticated) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">
        Checking Admin access...
      </div>
    );
  }

  return (
    <div className="admin-shell min-h-screen">
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-slate-950/40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        aria-label="Admin navigation"
        className={`admin-sidebar fixed left-0 top-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto p-4 transition-transform duration-300 ease-in-out md:translate-x-0 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-8 flex items-center justify-between gap-2 px-2 pt-2">
          <Link href="/admin/dashboard" className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-sm font-bold text-white">MP</span>
            <span><span className="block text-sm font-bold">Mindful Photography</span><span className="block text-xs text-slate-500">Admin workspace</span></span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
        <nav className="flex flex-col gap-1">
          {navigation.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`admin-nav-link ${active ? "bg-blue-50 text-blue-700" : ""}`}
                onClick={() => setIsSidebarOpen(false)}
              >
                <Icon size={17} /><span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-slate-100 pt-4">
          <button type="button" onClick={handleLogout} className="admin-nav-link w-full text-left text-red-600 hover:bg-red-50">
            <LogOut size={17} /><span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 md:ml-64">
        <header className="fixed left-0 right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-[#D3D4D8] bg-[#F5F5F5] px-4 text-[#676D6E] shadow-sm sm:px-5 md:left-64 md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-controls="admin-sidebar"
              aria-expanded={isSidebarOpen}
              className="rounded-lg p-2 text-[#676D6E] transition hover:bg-[#3FBAC2]/10 hover:text-[#3FBAC2] md:hidden"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div><p className="text-sm font-semibold text-[#676D6E]">Administration</p><p className="text-xs text-[#676D6E]/80">Mindful Photography</p></div>
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="Open admin profile"
              aria-haspopup="true"
              aria-expanded={isProfileOpen}
              onClick={() => setIsProfileOpen((open) => !open)}
              className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-[#D3D4D8] bg-[#F5F5F5] text-[#676D6E] transition hover:border-[#3FBAC2] hover:bg-[#3FBAC2]/10 hover:text-[#3FBAC2]"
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
                <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#D3D4D8] bg-[#F5F5F5] p-4 text-[#676D6E] shadow-lg">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#3FBAC2]/10 text-[#3FBAC2]">
                      {profilePhoto ? <img src={profilePhoto} alt="Admin profile" className="h-full w-full object-cover" /> : <UserRound size={23} strokeWidth={1.6} />}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#676D6E]">Admin</p>
                      <p className="text-xs text-[#676D6E]/80">Administrator</p>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#D3D4D8] pt-3">
                    <Link
                      href="/admin/dashboard/profile"
                      onClick={() => setIsProfileOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium text-[#676D6E] hover:bg-[#3FBAC2]/10 hover:text-[#3FBAC2]"
                    >
                      View profile
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </header>
        <div aria-hidden="true" className="h-16" />
        <main className="mx-auto max-w-7xl p-4 sm:p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
