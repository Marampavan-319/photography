import Link from "next/link";
import { Activity, Boxes, ClipboardList, CreditCard, History, LayoutDashboard, Package, Users, UserRoundCog, Store } from "lucide-react";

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

export default function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-shell flex min-h-screen">
      <aside className="admin-sidebar hidden shrink-0 flex-col p-4 md:flex">
        <Link href="/admin/dashboard" className="mb-8 flex items-center gap-3 px-2 pt-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-sm font-bold text-white">MP</span>
          <span><span className="block text-sm font-bold">Mindful Photography</span><span className="block text-xs text-slate-500">Admin workspace</span></span>
        </Link>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
        <nav className="flex flex-col gap-1">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="admin-nav-link"><Icon size={17} /><span>{label}</span></Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-slate-100 pt-4">
          <Link href="/admin" className="admin-nav-link"><Activity size={17} /><span>Portal landing</span></Link>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div><p className="text-sm font-semibold">Administration</p><p className="text-xs text-slate-500">Mindful Photography</p></div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">Admin workspace</span>
        </header>
        <main className="mx-auto max-w-7xl p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
