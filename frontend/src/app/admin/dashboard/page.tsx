"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Package, Users, ShoppingBag, CreditCard, UserRoundCheck, Store,
  ArrowUpRight, Activity, Boxes, Clock3, Wallet,
} from "lucide-react";
import { PRODUCTS } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { useRouter } from "next/navigation";
import {
  backendAdminDashboard,
  backendCustomersTotal,
  backendManufacturers,
  ExpressApiError,
  refreshBackendAdminDashboard,
  refreshBackendCustomers,
  refreshBackendManufacturers,
} from "@/lib/backend-v2";
import { clearAdminAuthSession } from "@/lib/adminAuth";
import {
  listManufacturerCustomers,
  listManufacturerOrders,
  readApprovedAmbassadors,
  readManufacturerAccounts,
  readApplications,
  listAmbassadorPayouts,
  listPortalActivity,
  readProductStock,
  listStockMovements,
} from "@/lib/portal-data";

type DashboardSnapshot = {
  customers: number;
  orders: number;
  ambassadors: number;
  pendingApplications: number;
  products: number;
  combos: number;
  manufacturers: number | null;
  confirmedRevenue: number;
  pendingCustomerPayments: number;
  pendingAmbassadorPayouts: number;
  deliveredOrders: number;
  stockUnits: number;
  stockMovements: number;
  recentActivity: ReturnType<typeof listPortalActivity>;
};

const emptySnapshot: DashboardSnapshot = {
  customers: 0, orders: 0, ambassadors: 0, pendingApplications: 0,
  products: 0, combos: 0, manufacturers: null, confirmedRevenue: 0,
  pendingCustomerPayments: 0, pendingAmbassadorPayouts: 0,
  deliveredOrders: 0, stockUnits: 0, stockMovements: 0, recentActivity: [],
};

const modules = [
  { title: "Our Product", description: "Browse the active product catalogue and combo collections.", href: "/admin/dashboard/products", icon: Package, accent: "magenta" as const },
  { title: "Customers", description: "Review registered customers, profiles and order history.", href: "/admin/dashboard/customers", icon: Users },
  { title: "Orders", description: "Monitor customer orders and fulfilment progress.", href: "/admin/dashboard/orders", icon: ShoppingBag, accent: "indigo" as const },
  { title: "Payments", description: "Review customer payments and Ambassador payout requests.", href: "/admin/dashboard/payments-alerts", icon: CreditCard },
  { title: "Ambassadors", description: "Manage applications, referrals and commissions.", href: "/admin/dashboard/ambassadors", icon: UserRoundCheck, accent: "indigo" as const },
  { title: "Manufacturers", description: "Review manufacturer account and production management availability.", href: "/admin/dashboard/manufacturers", icon: Store },
];

function isDemoRecord(record: { id?: unknown; email?: unknown }): boolean {
  const id = String(record.id || "").toUpperCase();
  const email = String(record.email || "").trim().toLowerCase();
  return email.endsWith("@mindful.demo") || /^(CUST|AMB|MFG|ADMIN|APP)-DEMO-/.test(id);
}

function formatINR(value: number): string {
  return value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
}

function StatCard({ label, value, hint, href, icon: Icon, accent }: {
  label: string; value: string; hint: string; href?: string; icon: typeof Package; accent?: "indigo" | "magenta" | "emerald";
}) {
  const iconStyle =
    accent === "magenta"
      ? "bg-[#FFF4F0] text-[#DB2777]"
      : accent === "indigo"
        ? "bg-[#EEF2FF] text-[#4F46E5]"
        : accent === "emerald"
          ? "bg-[#E6F7EE] text-[#1E9E63]"
          : "bg-[#F8F9FA] text-[#6B7280]";
  const content = <>
    <div className="flex items-start justify-between gap-3">
      <p className="text-xs font-medium text-[#6B7280]">{label}</p>
      <span className={`grid h-8 w-8 place-items-center rounded-lg ${iconStyle}`}><Icon size={16}/></span>
    </div>
    <p className="mt-3 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">{value}</p>
    <p className="mt-1 text-[11px] text-[#6B7280]">{hint}</p>
  </>;
  return href
    ? <Link href={href} className="admin-card block p-4 transition hover:border-[#FF5C35]/40">{content}</Link>
    : <article className="admin-card p-4">{content}</article>;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(emptySnapshot);
  const [dashboardError, setDashboardError] = useState("");

  const refresh = useCallback(() => {
    // Exclude legacy demo identities before calculating any dependent totals.
    const customers = listManufacturerCustomers().filter(customer => !isDemoRecord(customer));
    const orders = listManufacturerOrders().filter(order => !isDemoRecord({ id: order.id, email: order.customerEmail }));
    const ambassadors = readApprovedAmbassadors();
    const ambassadorIds = new Set(ambassadors.map(account => account.id));
    const applications = readApplications();
    const payouts = listAmbassadorPayouts().filter(item => ambassadorIds.has(item.ambassadorId));
    const stock = readProductStock();
    const movements = listStockMovements();
    const activity = listPortalActivity()
      .filter(item => !isDemoRecord({ id: item.recordId }) && !item.details.toLowerCase().includes("@mindful.demo"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const apiDash = backendAdminDashboard();
    const apiMfgs = backendManufacturers();
    const apiCustomerTotal = backendCustomersTotal();

    setSnapshot({
      customers: apiCustomerTotal,
      orders: apiDash ? apiDash.orders.total : orders.length,
      ambassadors: ambassadors.length,
      pendingApplications: applications.filter(item => item.status === "Pending").length,
      products: PRODUCTS.length,
      combos: COMBO_COLLECTIONS.length,
      manufacturers: apiMfgs.filter(account => account.active).length,
      confirmedRevenue: apiDash ? apiDash.orders.totalRevenue : 0,
      pendingCustomerPayments: orders.filter(order => !order.paymentStatus || order.paymentStatus === "Pending").length,
      pendingAmbassadorPayouts: payouts.filter(item => item.status === "Requested").length,
      deliveredOrders: apiDash ? (apiDash.orders.byStage[8] ?? 0) : 0,
      stockUnits: apiDash ? apiDash.inventory.activeSkus : 0,
      stockMovements: movements.length,
      recentActivity: activity.slice(0, 8),
    });
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      refreshBackendAdminDashboard(),
      refreshBackendCustomers(20, 0),
      refreshBackendManufacturers(),
    ]).then((results) => {
      if (!active) return;
      const firstRejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (firstRejected?.reason instanceof ExpressApiError && firstRejected.reason.status === 401) {
        clearAdminAuthSession();
        router.replace("/admin/login");
        return;
      }
      if (results.every((r) => r.status === "rejected")) {
        setDashboardError("Unable to load dashboard metrics from server.");
      }
      refresh();
    });
    return () => {
      active = false;
    };
  }, [refresh, router]);

  useEffect(() => {
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("mp-catalogue-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("mp-catalogue-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const metrics = [
    { label: "Customers", value: snapshot.customers.toLocaleString("en-IN"), hint: "Registered customer accounts", href: "/admin/dashboard/customers", icon: Users },
    { label: "Orders", value: snapshot.orders.toLocaleString("en-IN"), hint: `${snapshot.deliveredOrders} delivered`, href: "/admin/dashboard/orders", icon: ShoppingBag, accent: "indigo" as const },
    { label: "Products", value: snapshot.products.toLocaleString("en-IN"), hint: "Active catalogue products", href: "/admin/dashboard/products", icon: Package, accent: "magenta" as const },
    { label: "Combo collections", value: snapshot.combos.toLocaleString("en-IN"), hint: "Published themed collections", href: "/admin/dashboard/products", icon: Boxes, accent: "magenta" as const },
    { label: "Ambassadors", value: snapshot.ambassadors.toLocaleString("en-IN"), hint: `${snapshot.pendingApplications} applications awaiting review`, href: "/admin/dashboard/ambassadors", icon: UserRoundCheck, accent: "indigo" as const },
    { label: "Manufacturers", value: snapshot.manufacturers === null ? "—" : snapshot.manufacturers.toLocaleString("en-IN"), hint: "Active manufacturer accounts", href: "/admin/dashboard/manufacturers", icon: Store },
    { label: "Confirmed revenue", value: formatINR(snapshot.confirmedRevenue), hint: "Orders with confirmed customer payment", href: "/admin/dashboard/payments-alerts", icon: Wallet, accent: "emerald" as const },
    { label: "Payments to review", value: (snapshot.pendingCustomerPayments + snapshot.pendingAmbassadorPayouts).toLocaleString("en-IN"), hint: `${snapshot.pendingCustomerPayments} customer · ${snapshot.pendingAmbassadorPayouts} Ambassador payouts`, href: "/admin/dashboard/payments-alerts", icon: CreditCard },
    { label: "Stock units", value: snapshot.stockUnits.toLocaleString("en-IN"), hint: `${snapshot.stockMovements} recorded stock movements`, href: "/admin/dashboard/stock", icon: Boxes },
  ];

  return <div className="space-y-7">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B7280]">Overview</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">Dashboard</h1>
        <p className="mt-1 text-sm text-[#6B7280]">Live counts and activity from the records currently available across the portals.</p>
      </div>
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E6F7EE] bg-[#E6F7EE] px-3 py-1.5 text-xs font-medium text-[#1E9E63]">
        <Activity size={13}/> Updates automatically
      </span>
    </header>

    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {metrics.map(metric => <StatCard key={metric.label} {...metric}/>)}
    </section>

    <section>
      <div className="mb-3">
        <h2 className="font-semibold text-[#111827]">Portal management</h2>
        <p className="mt-1 text-xs text-[#6B7280]">Open a module to inspect and manage its current records.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modules.map(({ title, description, href, icon: Icon, accent }) => <Link key={title} href={href} className="admin-card flex items-center gap-3 p-4 transition hover:border-[#FF5C35]/40">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accent === "magenta" ? "bg-[#FFF4F0] text-[#DB2777]" : accent === "indigo" ? "bg-[#EEF2FF] text-[#4F46E5]" : "bg-[#F8F9FA] text-[#111827]"}`}><Icon size={19}/></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111827]">{title}</span>
            <span className="mt-1 block text-xs text-[#6B7280]">{description}</span>
          </span>
          <ArrowUpRight size={16} className="text-[#6B7280]"/>
        </Link>)}
      </div>
    </section>

    <section className="admin-card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-[#111827]">Recent activity</h2>
          <p className="mt-1 text-xs text-[#6B7280]">Latest recorded changes from customer, Ambassador, Manufacturer and Admin workflows.</p>
        </div>
        <Link href="/admin/dashboard/histories" className="text-xs font-semibold text-[#FF5C35] hover:underline">View history</Link>
      </div>
      {snapshot.recentActivity.length ? <div className="mt-4 divide-y divide-[#E5E7EB]">
        {snapshot.recentActivity.map(item => <div key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#111827]">{item.action}</p>
            <p className="mt-1 text-xs text-[#6B7280]">{item.details}</p>
            <p className="mt-1 text-[11px] text-[#6B7280]">{item.portal} · {item.actor} · {item.recordId}</p>
          </div>
          <time className="shrink-0 text-[11px] text-[#6B7280]">{new Date(item.createdAt).toLocaleString("en-IN")}</time>
        </div>)}
      </div> : <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">
        <Clock3 size={16} className="mb-2"/>No activity has been recorded yet. New registrations, orders, delivery updates, stock changes and payout events will appear here when recorded.
      </div>}
    </section>
  </div>;
}