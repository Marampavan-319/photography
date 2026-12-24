"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { verifyManufacturerSessionWithApi } from "@/lib/manufacturerAuth";

export function ManufacturerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void verifyManufacturerSessionWithApi()
      .then((verified) => {
        if (!active) return;
        if (verified) {
          setReady(true);
        } else {
          router.replace("/manufacturer/login");
        }
      })
      .catch(() => {
        if (!active) return;
        router.replace("/manufacturer/login");
      });
    return () => {
      active = false;
    };
  }, [router]);
  if (!ready) return <div className="grid min-h-screen place-items-center bg-[#FFFFFF] text-sm text-[#6B7280]">Checking manufacturer access…</div>;
  return children;
}
