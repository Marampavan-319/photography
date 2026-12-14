"use client";
import Link from "next/link";
import { Package, Users, ShoppingBag, CreditCard, UserRoundCheck, Store, ArrowUpRight } from "lucide-react";
const modules = [
  { title: "Products & Combos", description: "Browse the original catalogue.", href: "/admin/dashboard/products", icon: Package },
  { title: "Customers", description: "Customer accounts will appear here when registered.", href: "/admin/dashboard/customers", icon: Users },
  { title: "Orders", description: "Customer orders and fulfilment progress.", href: "/admin/dashboard/orders", icon: ShoppingBag },
  { title: "Payments", description: "Verified customer payments and partner payouts.", href: "/admin/dashboard/payments-alerts", icon: CreditCard },
  { title: "Ambassadors", description: "Applications, referrals and commissions.", href: "/admin/dashboard/ambassadors", icon: UserRoundCheck },
  { title: "Manufacturers", description: "Manufacturer accounts and assigned work.", href: "/admin/dashboard/manufacturers", icon: Store },
];
const metrics = [["Customers", "0"], ["Orders", "0"], ["Ambassadors", "0"], ["Manufacturers", "0"], ["Payments", "₹0"], ["Stock movements", "0"]];
export default function AdminDashboardPage() {
  return <div className="space-y-7">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8B8178]">Overview</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Dashboard</h1><p className="mt-1 text-sm text-[#77736D]">A live overview of activity across the four portals.</p></div>
      <span className="rounded-full border border-[#E6E2DC] px-3 py-1.5 text-xs text-[#77736D]">No operational records yet</span>
    </header>
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {metrics.map(([label, value]) => <article key={label} className="admin-card p-4"><p className="text-xs text-[#77736D]">{label}</p><p className="mt-3 text-2xl font-semibold text-[#34312E]">{value}</p></article>)}
    </section>
    <section><div className="mb-3"><h2 className="font-semibold text-[#34312E]">Portal management</h2><p className="mt-1 text-xs text-[#77736D]">Open a module to review records when they become available.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modules.map(({ title, description, href, icon: Icon }) => <Link key={title} href={href} className="admin-card flex items-center gap-3 p-4 transition hover:border-[#CFC8BF]"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><Icon size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#34312E]">{title}</span><span className="mt-1 block text-xs text-[#77736D]">{description}</span></span><ArrowUpRight size={16} className="text-[#99938B]"/></Link>)}
      </div>
    </section>
    <section className="admin-card p-6"><h2 className="font-semibold text-[#34312E]">Recent activity</h2><p className="mt-2 text-sm text-[#77736D]">No activity has been recorded yet. Customer registrations, orders, manufacturer updates, ambassador referrals and payment events will appear here when connected to the shared records.</p></section>
  </div>;
}
