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

export default function AmbassadorPostDetailPage() {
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
        Loading campus post...
      </main>
    );
  }

  return (
    <AmbassadorShell
      session={session}
      activeNav="notifications"
      unreadNotifications={0}
      title="Campus Posts Unavailable"
      subtitle="Campus post delivery is not yet supported by the server API."
    >
      <div className="admin-card p-8 text-center space-y-4">
        <h2 className="text-lg font-semibold text-[#111827]">
          Campus Posts Not Yet Available
        </h2>
        <p className="mx-auto max-w-md text-sm text-[#6B7280]">
          Campus posts and media galleries require database post tables and
          server API support before they can be displayed here.
        </p>
        <Link
          href="/ambassador/dashboard?section=notifications"
          className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#e84e29]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Notifications</span>
        </Link>
      </div>
    </AmbassadorShell>
  );
}
