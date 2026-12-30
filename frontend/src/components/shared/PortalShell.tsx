"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { portalForPath, selectBackendPortal } from "@/lib/backend-v2";
import { StoreProvider } from "@/context/StoreContext";
import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";
import { ToastBanner } from "@/components/shared/ToastBanner";
import { ChatbotWidget } from "@/components/customer/ChatbotWidget";

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    const referralCode = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (referralCode) {
      window.localStorage.setItem("mp_pending_referral_v1", referralCode);
    }
  }, [pathname]);


  const portal=portalForPath(pathname||"/");
  const [selected,setSelected]=useState<string|null>(null);
  useLayoutEffect(()=>{
    selectBackendPortal(portal);
    let current = true;
    queueMicrotask(() => { if (current) setSelected(portal); });
    return () => { current = false; };
  },[portal]);
  if(selected!==portal)return null;
  return (
    <StoreProvider key={portal}>
      {!isAdminRoute && <Navbar />}
      <div className="flex-1 flex flex-col">{children}</div>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <ToastBanner />}
      {portal === "customer" && <ChatbotWidget />}
    </StoreProvider>
  );
}
