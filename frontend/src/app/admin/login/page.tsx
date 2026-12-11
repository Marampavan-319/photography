import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AdminLoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="admin-card w-full max-w-md p-8 shadow-sm">
        <Link href="/admin" className="mb-8 inline-flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white"><ShieldCheck size={21} /></span>
          <span><span className="block font-semibold">Mindful Photography</span><span className="block text-xs text-slate-500">Admin Portal</span></span>
        </Link>
        <h1 className="text-2xl font-bold">Admin sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Sign-in interface foundation. Secure authentication will be connected as a separate implementation step.</p>
        <div className="mt-7 space-y-4">
          <label className="block text-sm font-medium">Email address<input className="admin-input mt-2" type="email" placeholder="admin@example.com" disabled /></label>
          <label className="block text-sm font-medium">Password<input className="admin-input mt-2" type="password" placeholder="Enter your password" disabled /></label>
          <button className="admin-button w-full cursor-not-allowed opacity-50" disabled type="button">Authentication not configured yet</button>
        </div>
        <Link href="/admin" className="mt-6 inline-block text-sm font-medium text-blue-700 hover:underline">Back to Admin Portal</Link>
      </section>
    </main>
  );
}
