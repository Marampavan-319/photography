"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowUpRight, Box, CheckCircle2, Clock3,
  CreditCard, Package, Store, Users, AlertTriangle,
  UserRoundCheck, ChevronRight, TrendingUp
} from "lucide-react";

const activity = [
  { title: "New customer registered", detail: "Ananya R. created an account", time: "8 minutes ago", type: "Customer" },
  { title: "New order received", detail: "ORD-2048 · Family Collection", time: "24 minutes ago", type: "Order" },
  { title: "Ambassador application submitted", detail: "Karthik S. · Application AMB-018", time: "1 hour ago", type: "Ambassador" },
  { title: "Production status updated", detail: "ORD-2041 moved to quality check", time: "2 hours ago", type: "Manufacturer" },
  { title: "Payment marked completed", detail: "PAY-089 · Manufacturer payout", time: "3 hours ago", type: "Payment" },
  { title: "Stock quantity updated", detail: "Photo Frame 12×8 · 24 units added", time: "4 hours ago", type: "Stock" },
];

const bars = [42, 58, 48, 72, 61, 84, 68, 92, 75, 64, 86, 100];
const chartColors = ["#6F91B5", "#83A99A", "#D6A56F", "#A58AB8", "#D18478", "#6FAFB0", "#B69B68", "#8297C7", "#91A86F", "#C58DA8", "#7D9DAE", "#C49A78"];

function StatCard({ label, value, hint, icon: Icon, trend }: { label: string; value: string; hint: string; icon: React.ElementType; trend?: string }) {
  return <section className="admin-card min-w-0 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-[#77736D] sm:text-sm">{label}</p>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><Icon size={18}/></span>
    </div>
    <p className="mt-4 text-2xl font-semibold tracking-tight text-[#34312E] sm:text-3xl">{value}</p>
    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-[#77736D]">
      {trend && <span className="inline-flex items-center gap-1 font-semibold text-[#756B63]"><ArrowUpRight size={13}/>{trend}</span>}
      <span>{hint}</span>
    </div>
  </section>;
}

function BarChart({ title, subtitle, values = bars, labels = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] }: { title: string; subtitle: string; values?: number[]; labels?: string[] }) {
  return <section className="admin-card p-5">
    <div className="mb-5"><h2 className="font-semibold text-[#34312E]">{title}</h2><p className="mt-1 text-xs text-[#77736D]">{subtitle}</p></div>
    <div className="flex h-40 items-end gap-2 border-b border-[#E6E2DC] pb-2">
      {values.map((v, i) => <div key={i} className="group flex h-full flex-1 flex-col justify-end">
        <div title={`${labels[i] ?? i}: ${v}`} className="w-full rounded-t-md transition hover:brightness-90" style={{ height: (v / Math.max(...values)) * 100 + "%", backgroundColor: chartColors[i % chartColors.length] }} />
      </div>)}
    </div>
    <div className="mt-2 flex justify-between text-[10px] text-[#99938B]">{labels.map((l) => <span key={l}>{l}</span>)}</div>
  </section>;
}

export default function AdminDashboardPage() {
  const [range, setRange] = useState("Last 30 days");
  const rangeLabel = useMemo(() => range === "Custom range" ? "Sample view · choose a date range in the live system" : "Sample data · " + range.toLowerCase(), [range]);
  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8B8178]">Overview</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Dashboard</h1><p className="mt-1 text-sm text-[#77736D]">A snapshot of your photography business.</p></div>
      <label className="flex items-center gap-2 text-xs text-[#77736D]">Date range
        <select value={range} onChange={e=>setRange(e.target.value)} className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm text-[#45413D] outline-none focus:border-[#B9AFA5]">
          {["Today","Last 7 days","Last 30 days","This month","Last month","This year","Custom range"].map(x=><option key={x}>{x}</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-[#99938B]">{rangeLabel}</p>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Total products" value="28" hint="Across 5 categories" icon={Package}/>
      <StatCard label="Total customers" value="1,284" hint="Registered accounts" icon={Users} trend="+8.4%"/>
      <StatCard label="Pending orders" value="36" hint="Need fulfilment" icon={Clock3}/>
      <StatCard label="Completed orders" value="842" hint="Successfully delivered" icon={CheckCircle2} trend="+12.6%"/>
      <StatCard label="Pending payments" value="₹48,650" hint="Awaiting settlement" icon={CreditCard}/>
      <StatCard label="Completed payments" value="₹6,82,400" hint="Verified payments" icon={TrendingUp} trend="+9.2%"/>
      <StatCard label="Total ambassadors" value="42" hint="8 currently active" icon={UserRoundCheck}/>
      <StatCard label="Total manufacturers" value="12" hint="10 currently active" icon={Store}/>
    </div>
    <section>
      <div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold text-[#34312E]">Action required</h2><p className="mt-1 text-xs text-[#77736D]">Items that may need Admin attention.</p></div><span className="rounded-full border border-[#E6E2DC] px-3 py-1 text-xs text-[#77736D]">3 alerts</span></div>
      <div className="grid gap-3 lg:grid-cols-3">
        {[{title:"Ambassador applications",count:"5 pending",desc:"Review new applications.",href:"/admin/dashboard/ambassadors",icon:Users},{title:"Low-stock products",count:"3 products",desc:"Review inventory levels.",href:"/admin/dashboard/stock",icon:Box},{title:"Orders requiring attention",count:"4 orders",desc:"Delayed or awaiting action.",href:"/admin/dashboard/orders",icon:AlertTriangle}].map(x=><Link href={x.href} key={x.title} className="admin-card flex items-center gap-3 p-4 transition hover:border-[#CFC8BF]"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><x.icon size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#34312E]">{x.title}</span><span className="mt-1 block text-xs text-[#77736D]">{x.desc}</span></span><span className="text-right"><span className="block text-xs font-semibold text-[#756B63]">{x.count}</span><ChevronRight size={16} className="ml-auto mt-1 text-[#99938B]"/></span></Link>)}
      </div>
    </section>
    <section>
      <div className="mb-3"><h2 className="font-semibold text-[#34312E]">Analytics & performance</h2><p className="mt-1 text-xs text-[#77736D]">Illustrative trends for the selected date range.</p></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <BarChart title="Orders overview" subtitle="Orders received and completed · sample counts" values={[28,35,31,46,40,55,48,62,58,70,64,82]}/>
        <BarChart title="Revenue overview" subtitle="Verified successful payments · sample ₹ thousands" values={[22,30,28,36,42,39,54,48,62,58,72,88]}/>
        <BarChart title="Product performance" subtitle="Units ordered by month · sample data" values={[35,48,40,55,50,68,62,74,69,82,77,94]} labels={["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]}/>
        <BarChart title="Customer growth" subtitle="New customer registrations · sample counts" values={[18,24,22,30,34,32,41,45,43,52,58,66]}/>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="admin-card p-5">
          <h3 className="font-semibold text-[#34312E]">Order status distribution</h3>
          <div className="mt-4 space-y-3">
            {[
              { name: "Completed", value: 72, color: "#83A99A" },
              { name: "In production", value: 14, color: "#6F91B5" },
              { name: "Awaiting quality check", value: 7, color: "#D6A56F" },
              { name: "Ready for dispatch", value: 4, color: "#A58AB8" },
              { name: "Pending confirmation", value: 3, color: "#D18478" },
            ].map((item) => (
              <div key={item.name}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[#77736D]">{item.name}</span>
                  <span className="font-medium text-[#45413D]">{item.value}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#EFEBE6]">
                  <div className="h-full rounded-full" style={{ width: item.value + "%", backgroundColor: item.color }} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="admin-card p-5">
          <h3 className="font-semibold text-[#34312E]">Ambassador performance</h3>
          <p className="mt-1 text-xs text-[#77736D]">Attributed orders · sample data</p>
          <div className="mt-4 space-y-4">
            {[
              { name: "Karthik S.", orders: 38 },
              { name: "Ananya M.", orders: 31 },
              { name: "Rahul P.", orders: 24 },
              { name: "Divya R.", orders: 19 },
            ].map((item, index) => (
              <div key={item.name}>
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[#EFEBE6] text-xs font-semibold text-[#756B63]">
                    {item.name.split(" ").map((part) => part[0]).join("")}
                  </span>
                  <span className="flex-1 text-sm text-[#45413D]">{item.name}</span>
                  <span className="text-xs text-[#77736D]">{item.orders} orders</span>
                </div>
                <div className="ml-11 mt-2 h-2 overflow-hidden rounded-full bg-[#F0EEEB]">
                  <div className="h-full rounded-full" style={{ width: (item.orders / 38 * 100) + "%", backgroundColor: chartColors[index] }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </section>
    <section className="admin-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#E6E2DC] p-5"><div><h2 className="font-semibold text-[#34312E]">Recent activity</h2><p className="mt-1 text-xs text-[#77736D]">Latest events across the application.</p></div><Link href="/admin/dashboard/histories" className="text-xs font-semibold text-[#756B63] hover:underline">View histories</Link></div>
      <div className="divide-y divide-[#EEEAE5]">{activity.map((a,i)=><div key={i} className="flex items-start gap-3 px-5 py-3"><span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F3F0EC] text-[#756B63]"><Activity size={15}/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium text-[#45413D]">{a.title}</p><p className="mt-0.5 text-xs text-[#77736D]">{a.detail}</p></div><span className="whitespace-nowrap text-[11px] text-[#99938B]">{a.time}</span></div>)}</div>
    </section>
    <p className="text-center text-[11px] text-[#A19A92]">Demo workspace · All figures and activity are illustrative sample data, not live business records.</p>
  </div>;
}
