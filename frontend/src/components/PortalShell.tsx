"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { StoreProvider } from "@/context/StoreContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ToastBanner } from "@/components/ToastBanner";

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    const referralCode = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (referralCode) {
      window.localStorage.setItem("mp_pending_referral_v1", referralCode);
    }
  }, [pathname]);

  return (
    <StoreProvider>
      {!isAdminRoute && <Navbar />}
      <div className="flex-1 flex flex-col">{children}</div>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <ToastBanner />}
    </StoreProvider>
  );
}
