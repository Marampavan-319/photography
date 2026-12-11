"use client";

import Link from "next/link";
import { ShieldCheck, Boxes, ClipboardList, Users } from "lucide-react";

const highlights = [
  { icon: Boxes, title: "Central oversight", text: "Manage catalogue, combos and stock workflows." },
  { icon: ClipboardList, title: "Order visibility", text: "Review order activity and operational status." },
  { icon: Users, title: "Account administration", text: "Manage customer, ambassador and manufacturer accounts." },
];

export default function AdminLandingPage() {
  return (
    <main className="min-h-screen bg-white">
      <header className="flex items-center justify-between border-b border-slate-200 px-6 py-5 md:px-12">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white"><ShieldCheck size={21} /></span>
          <div>
            <p className="font-semibold tracking-tight">Mindful Photography</p>
            <p className="text-xs text-slate-500">Administration</p>
          </div>
        </div>
        <Link className="admin-button" href="/admin/login">Admin Login</Link>
      </header>
      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1.15fr_.85fr] md:items-center md:px-12">
        <div>
          <p className="mb-4 text-sm font-semibold uppercase tracking-[.16em] text-blue-700">Admin Portal</p>
          <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight text-slate-950 md:text-5xl">One workspace for business administration.</h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Manage platform records, monitor activity and oversee the operations of Mindful Photography.</p>
          <Link className="admin-button mt-8" href="/admin/login">Continue to Admin Login</Link>
        </div>
        <div className="grid gap-4">
          {highlights.map(({ icon: Icon, title, text }) => (
            <div className="admin-card flex gap-4 p-5" key={title}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><Icon size={21} /></span>
              <div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{text}</p></div>
            </div>
          ))}
        </div>
      </section>
      <footer className="border-t border-slate-200 px-6 py-5 text-center text-xs text-slate-500">Mindful Photography · Admin Portal</footer>
    </main>
  );
}
