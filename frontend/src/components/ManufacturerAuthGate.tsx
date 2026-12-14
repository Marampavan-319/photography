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
    setReady(true);
    const recheck = () => {
      if (!getManufacturerSession()) router.replace("/manufacturer/login");
    };
    window.addEventListener("mp-portal-data-updated", recheck);
    window.addEventListener("storage", recheck);
    return () => {
      window.removeEventListener("mp-portal-data-updated", recheck);
      window.removeEventListener("storage", recheck);
    };
  }, [router]);
  if (!ready) return <div className="grid min-h-[40vh] place-items-center text-sm text-[#77736D]">Checking manufacturer access…</div>;
  return children;
}
