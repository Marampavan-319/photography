"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Boxes, ClipboardList, CreditCard, History, LayoutDashboard, LogOut, Package, Store, UserRoundCog, Users } from "lucide-react";

const ADMIN_SESSION_KEY = "mindful_admin_authenticated";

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

  useEffect(() => {
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) !== "true") {
      router.replace("/admin/login");
      return;
    }
    setIsAuthenticated(true);
  }, [router]);

  function handleLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setIsAuthenticated(false);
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
    <div className="admin-shell flex min-h-screen">
      <aside className="admin-sidebar hidden shrink-0 flex-col p-4 md:flex">
        <Link href="/admin/dashboard" className="mb-8 flex items-center gap-3 px-2 pt-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-sm font-bold text-white">MP</span>
          <span><span className="block text-sm font-bold">Mindful Photography</span><span className="block text-xs text-slate-500">Admin workspace</span></span>
        </Link>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
        <nav className="flex flex-col gap-1">
          {navigation.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`admin-nav-link ${active ? "bg-blue-50 text-blue-700" : ""}`}>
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
      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div><p className="text-sm font-semibold">Administration</p><p className="text-xs text-slate-500">Mindful Photography</p></div>
          <button type="button" onClick={handleLogout} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
            <LogOut size={16} /><span>Logout</span>
          </button>
        </header>
        <main className="mx-auto max-w-7xl p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
