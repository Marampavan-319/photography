import { Activity, CheckCircle2, Clock3, CreditCard, Package, Users } from "lucide-react";

const metrics = [
  { label: "Total products", icon: Package },
  { label: "Customers", icon: Users },
  { label: "Manufacturers", icon: Activity },
  { label: "Ambassadors", icon: Users },
  { label: "Pending orders", icon: Clock3 },
  { label: "Completed orders", icon: CheckCircle2 },
  { label: "Pending payments", icon: CreditCard },
  { label: "Completed payments", icon: CreditCard },
];

export default function AdminDashboardPage() {
  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-medium text-blue-700">Overview</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-sm text-slate-500">A central overview of products, accounts, orders and payments.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {metrics.map(({ label, icon: Icon }) => (
          <section className="admin-card min-w-0 p-3 sm:p-5" key={label}>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 text-xs text-slate-500 sm:text-sm">{label}</p>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 sm:h-9 sm:w-9"><Icon size={18} /></span>
            </div>
            <p className="mt-5 text-3xl font-semibold text-slate-400">—</p>
            <p className="mt-1 text-xs text-slate-400">Awaiting data connection</p>
          </section>
        ))}
      </div>
      <section className="admin-card mt-6 p-6">
        <h2 className="font-semibold">Activity overview</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">Recent activity and downloadable reports will appear here after the history and reporting workflows are implemented.</p>
      </section>
    </div>
  );
}
