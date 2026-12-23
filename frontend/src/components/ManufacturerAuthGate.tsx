"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { restoreBackend } from "@/lib/backend-v2";

export function ManufacturerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active=true; void restoreBackend().then(r=>{if(!active)return;if(r==="manufacturer")setReady(true);else router.replace("/manufacturer/login")}).catch(()=>router.replace("/manufacturer/login"));
    const revoked=()=>{setReady(false);router.replace("/manufacturer/login");};
    window.addEventListener("mp-account-access-revoked",revoked);
    window.addEventListener("mp-session-ended",revoked);
    return()=>{active=false;window.removeEventListener("mp-account-access-revoked",revoked);window.removeEventListener("mp-session-ended",revoked);};
  }, [router]);
  if (!ready) return <div className="grid min-h-screen place-items-center bg-[#FFFFFF] text-sm text-[#6B7280]">Checking manufacturer access…</div>;
  return children;
}
