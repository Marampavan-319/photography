"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getManufacturerSession } from "@/lib/portal-data";

export function ManufacturerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!getManufacturerSession()) {
      router.replace("/manufacturer/login");
      return;
    }
    const timer = window.setTimeout(() => {
      setReady(true);
    }, 0);
    const recheck = () => {
      if (!getManufacturerSession()) router.replace("/manufacturer/login");
    };
    window.addEventListener("mp-portal-data-updated", recheck);
    window.addEventListener("storage", recheck);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", recheck);
      window.removeEventListener("storage", recheck);
    };
  }, [router]);
  if (!ready) return <div className="grid min-h-screen place-items-center bg-[#FFFFFF] text-sm text-[#6B7280]">Checking manufacturer access…</div>;
  return children;
}
