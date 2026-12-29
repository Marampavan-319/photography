"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { restoreBackend } from "@/lib/backend-v2";

export function ManufacturerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error,setError]=useState("");
  const [attempt,setAttempt]=useState(0);
  useEffect(() => {
    let active=true; void restoreBackend().then(r=>{if(!active)return;if(r==="manufacturer")setReady(true);else router.replace("/manufacturer/login")}).catch(err=>{if(active)setError(err instanceof Error?err.message:"Unable to verify your session.");});
    const revoked=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.reason==="login"||(detail?.portal&&detail.portal!=="manufacturer"))return;setReady(false);router.replace("/manufacturer/login");};
    window.addEventListener("mp-account-access-revoked",revoked);
    window.addEventListener("mp-session-ended",revoked);
    return()=>{active=false;window.removeEventListener("mp-account-access-revoked",revoked);window.removeEventListener("mp-session-ended",revoked);};
  }, [router,attempt]);
  if(error&&!ready)return <div role="alert" className="grid min-h-screen place-content-center text-center p-8"><p>{error}</p><button className="mt-3 underline" onClick={()=>{setError("");setAttempt(v=>v+1);}}>Retry</button><button className="mt-3 underline" onClick={()=>router.replace("/manufacturer/login")}>Sign in</button></div>;
  if (!ready) return <div className="grid min-h-screen place-items-center bg-[#FFFFFF] text-sm text-[#6B7280]">Checking manufacturer access…</div>;
  return children;
}
