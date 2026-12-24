"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import {
  clearStoredAmbassadorAuthSession,
  isMatchingAmbassadorSession,
  readStoredAmbassadorAuthSession,
} from "@/lib/ambassadorApi";
import { AmbassadorShell } from "@/components/AmbassadorShell";

export default function AmbassadorShowcaseComboPage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const storedAuth = readStoredAmbassadorAuthSession();
      const currentSession = getAmbassadorSession();
      if (!isMatchingAmbassadorSession(storedAuth, currentSession)) {
        clearStoredAmbassadorAuthSession();
        setSession(null);
        setReady(false);
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        Opening combo details...
      </main>
    );
  }

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title="Combo Collections Unavailable"
      subtitle="Combo collections are not yet supported by the live catalogue API."
    >
      <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center space-y-4">
        <p className="text-sm text-[#6B7280] max-w-md mx-auto">
          Combo collection pricing and stock are not currently provided by the
          server catalogue endpoint. Browse published individual products in Our
          Product.
        </p>
        <Link
          href="/ambassador/showcase"
          className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to Our
          Product
        </Link>
      </div>
    </AmbassadorShell>
  );
}
